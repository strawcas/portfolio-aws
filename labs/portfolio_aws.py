"""Deployment helpers used by the portfolio's AWS notebook."""

import base64
import json
import os
import subprocess
import time
from contextlib import closing, contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
from uuid import uuid4
from zipfile import ZipFile

from botocore.config import Config
from botocore.exceptions import ClientError

WEB_STACK = "portfolio-web-staging"
WEB_REPOSITORY = "portfolio-web-staging"
ECR_REPOSITORY = "portfolio-chocnut-staging"
RUNTIME_NAME = "portfolio_chocnut_staging"
RUNTIME_ROLE_NAME = "portfolio-chocnut-staging-runtime"
ENDPOINT = "staging"


def wait_until(label, check, timeout=900):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        result = check()
        if result is not None:
            return result
        time.sleep(10)
    raise TimeoutError(
        f"Timed out waiting for {label}. Check its status in the AWS console before retrying."
    )


def allow(actions, resource):
    return {"Effect": "Allow", "Action": actions, "Resource": resource}


class PortfolioDeployment:
    def __init__(self, session, identity):
        self.session = session
        self.region = session.region_name
        self.account = identity["Account"]
        self.partition = identity["Arn"].split(":")[1]
        self.repo = Path(__file__).resolve().parent.parent
        revision = self.run("git", "rev-parse", "HEAD", capture_output=True, text=True)
        self.revision = revision.stdout.strip()
        self.artifacts = self.repo / ".portfolio-checks"
        self.bundle = self.artifacts / f"portfolio-{self.revision}.zip"
        self.record_name = f"{self.account}-{self.region}-{WEB_STACK}-{self.revision}"
        self.rollback_file = self.artifacts / f"{self.record_name}-rollback.json"

        self.ecr = session.client("ecr")
        self.iam = session.client("iam")
        self.core = session.client("bedrock-agentcore-control")
        self.cloudformation = session.client("cloudformation")
        self.secrets = session.client("secretsmanager")

    def run(self, *args, cwd=None, **kwargs):
        return subprocess.run(args, cwd=cwd or self.repo, check=True, **kwargs)

    def web_stack(self):
        try:
            stack = self.cloudformation.describe_stacks(StackName=WEB_STACK)["Stacks"][0]
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ValidationError" and "does not exist" in str(exc):
                return None
            raise
        if {"Key": "Project", "Value": "strawcas-portfolio"} not in stack.get("Tags", []):
            raise RuntimeError(f"{WEB_STACK} exists without the portfolio tag. Check the staging stack name.")
        return stack

    def package_source(self):
        self.web_stack()
        self.artifacts.mkdir(exist_ok=True)
        self.run("git", "archive", "--format=zip", f"--output={self.bundle}", self.revision)
        with ZipFile(self.bundle) as source:
            required = {"Dockerfile", ".dockerignore", "deploy/web-lambda.json", "runtime/Dockerfile"}
            missing = required.difference(source.namelist())
            if missing:
                raise RuntimeError(f"Release archive is missing: {', '.join(sorted(missing))}")
        print(f"Building the committed revision {self.revision}.")

    @contextmanager
    def docker_registry(self, registry):
        password = self.run(
            "aws", "ecr", "get-login-password",
            "--profile", self.session.profile_name, "--region", self.region,
            stdout=subprocess.PIPE,
        ).stdout.rstrip(b"\r\n")
        try:
            self.run(
                "docker", "login", "--username", "AWS", "--password-stdin", registry,
                input=password, stderr=subprocess.PIPE,
            )
        except subprocess.CalledProcessError as exc:
            details = exc.stderr.decode(errors="replace").strip()
            if "The stub received bad data" not in details:
                details = details.replace(password.decode("ascii"), "<redacted>")
                raise RuntimeError(f"Docker could not sign in to ECR. {details}") from None
        else:
            del password
            yield ("docker",), None
            return

        # Windows can reject ECR's token when Docker saves it in the credential store.
        # Keep the token in a private temporary config for this build only.
        host = self.run(
            "docker", "context", "inspect", "--format", "{{.Endpoints.docker.Host}}",
            capture_output=True, text=True,
        ).stdout.strip()
        if not host.startswith(("npipe://", "unix://")):
            raise RuntimeError(
                "Docker's credential store rejected the ECR token. Use a local Docker context "
                "or configure the Amazon ECR credential helper for the current context."
            )
        env = os.environ.copy()
        for name in ("DOCKER_CONTEXT", "BUILDX_CONFIG", "BUILDX_BUILDER"):
            env.pop(name, None)
        with TemporaryDirectory(prefix="portfolio-docker-") as directory:
            auth = base64.b64encode(b"AWS:" + password).decode("ascii")
            del password
            config = Path(directory) / "config.json"
            config.write_text(json.dumps({"auths": {registry: {"auth": auth}}}), encoding="utf-8")
            yield ("docker", "--config", directory, "--host", host), env

    def publish_image(self, name, label, *build_options):
        try:
            repository = self.ecr.describe_repositories(repositoryNames=[name])["repositories"][0]
        except self.ecr.exceptions.RepositoryNotFoundException:
            repository = self.ecr.create_repository(
                repositoryName=name, imageTagMutability="IMMUTABLE"
            )["repository"]

        repository_uri = repository["repositoryUri"]
        registry = repository_uri.split("/", 1)[0]

        def committed_image():
            return self.ecr.describe_images(
                repositoryName=name, imageIds=[{"imageTag": self.revision}]
            )["imageDetails"][0]

        try:
            image = committed_image()
        except self.ecr.exceptions.ImageNotFoundException:
            image = None

        if image is None:
            with self.docker_registry(registry) as (docker, env), TemporaryDirectory() as context:
                with ZipFile(self.bundle) as source:
                    source.extractall(context)
                self.run(
                    *docker, "buildx", "build", "--provenance=false", "--sbom=false",
                    *build_options, "-t", f"{repository_uri}:{self.revision}", "--push", ".",
                    cwd=context, env=env,
                )
            image = committed_image()
        else:
            print(f"Using the existing {label} image for this revision.")

        image_uri = f"{repository_uri}@{image['imageDigest']}"
        print(f"{label} image: {image_uri}")
        return repository, image_uri

    def build_images(self):
        self.package_source()
        _, web_image = self.publish_image(
            WEB_REPOSITORY, "Lambda", "--platform", "linux/amd64", "--target", "lambda"
        )
        repository, agent_image = self.publish_image(
            ECR_REPOSITORY, "AgentCore", "--platform", "linux/arm64", "-f", "runtime/Dockerfile"
        )
        return web_image, repository, agent_image

    def openrouter_secret(self, name):
        try:
            secret = self.secrets.describe_secret(SecretId=name)
        except self.secrets.exceptions.ResourceNotFoundException:
            raise RuntimeError(
                f"Secret {name!r} was not found in {self.region}. See the OpenRouter step in the notebook."
            ) from None
        prefix = f"arn:{self.partition}:secretsmanager:{self.region}:{self.account}:secret:"
        if not secret["ARN"].startswith(prefix):
            raise ValueError("Use a secret from this AWS account and Region.")
        if secret.get("DeletedDate"):
            raise RuntimeError("The OpenRouter secret is scheduled for deletion.")
        return secret["ARN"]

    def runtime_role(self, repository, secret_arn):
        core_arn_prefix = f"arn:{self.partition}:bedrock-agentcore:{self.region}:{self.account}:"
        logs_arn_prefix = f"arn:{self.partition}:logs:{self.region}:{self.account}:log-group:"
        runtime_logs = f"{logs_arn_prefix}/aws/bedrock-agentcore/runtimes/{RUNTIME_NAME}-*"
        identity_directory = f"{core_arn_prefix}workload-identity-directory/default"

        trust = {
            "Version": "2012-10-17",
            "Statement": [{
                "Effect": "Allow",
                "Principal": {"Service": "bedrock-agentcore.amazonaws.com"},
                "Action": "sts:AssumeRole",
                "Condition": {
                    "StringEquals": {"aws:SourceAccount": self.account},
                    "ArnLike": {"aws:SourceArn": f"{core_arn_prefix}*"},
                },
            }],
        }

        try:
            runtime_role = self.iam.get_role(RoleName=RUNTIME_ROLE_NAME)["Role"]
        except self.iam.exceptions.NoSuchEntityException:
            runtime_role = self.iam.create_role(
                RoleName=RUNTIME_ROLE_NAME,
                AssumeRolePolicyDocument=json.dumps(trust),
                Description="Execution role for the staging Chocnut AgentCore runtime",
            )["Role"]

        permissions = [
            allow(["ecr:GetAuthorizationToken"], "*"),
            allow(["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer"], repository["repositoryArn"]),
            allow(["secretsmanager:GetSecretValue"], secret_arn),
            allow(["logs:DescribeLogGroups"], f"{logs_arn_prefix}*"),
            allow(["logs:CreateLogGroup", "logs:DescribeLogStreams", "logs:PutResourcePolicy"], runtime_logs),
            allow(["logs:CreateLogStream", "logs:PutLogEvents"], f"{runtime_logs}:log-stream:*"),
            allow(
                ["bedrock-agentcore:GetWorkloadAccessToken"],
                [identity_directory, f"{identity_directory}/workload-identity/{RUNTIME_NAME}-*"],
            ),
        ]
        self.iam.put_role_policy(
            RoleName=RUNTIME_ROLE_NAME,
            PolicyName="portfolio-chocnut-runtime",
            PolicyDocument=json.dumps({"Version": "2012-10-17", "Statement": permissions}),
        )
        return runtime_role["Arn"]

    def ready_core(self, read, label, version_key, expected_version=None):
        def check():
            try:
                resource = read()
            except self.core.exceptions.ResourceNotFoundException:
                return None

            status = resource["status"]
            if status not in {"CREATING", "UPDATING", "READY"}:
                raise RuntimeError(f"{label} is {status}. {resource.get('failureReason', '')}")
            if status == "READY" and (expected_version is None or resource[version_key] == expected_version):
                return resource
            return None

        return wait_until(label, check)

    def deploy_runtime(self, image_uri, role_arn, secret_arn, model):
        runtime_environment = {"AGENTCORE_OPENROUTER_SECRET_ID": secret_arn}
        if model:
            runtime_environment["OPENROUTER_MODEL"] = model

        runtime_options = {
            "agentRuntimeArtifact": {"containerConfiguration": {"containerUri": image_uri}},
            "roleArn": role_arn,
            "networkConfiguration": {"networkMode": "PUBLIC"},
            "protocolConfiguration": {"serverProtocol": "HTTP", "port": 8080},
            "environmentVariables": runtime_environment,
        }
        matches = [
            item
            for page in self.core.get_paginator("list_agent_runtimes").paginate()
            for item in page["agentRuntimes"]
            if item["agentRuntimeName"] == RUNTIME_NAME
        ]
        if len(matches) > 1:
            raise RuntimeError(f"More than one runtime is named {RUNTIME_NAME}. Check the staging target.")

        if matches:
            runtime_id = matches[0]["agentRuntimeId"]
            current = self.ready_core(
                lambda: self.core.get_agent_runtime(agentRuntimeId=runtime_id),
                "current runtime", "agentRuntimeVersion",
            )
            if current.get("authorizerConfiguration"):
                raise RuntimeError("The existing runtime uses a custom authorizer. Select the dedicated IAM staging runtime.")
            same_settings = (
                current.get("agentRuntimeArtifact") == runtime_options["agentRuntimeArtifact"]
                and current.get("roleArn") == runtime_options["roleArn"]
                and current.get("environmentVariables") == runtime_environment
                and current["networkConfiguration"]["networkMode"] == "PUBLIC"
                and current["protocolConfiguration"]["serverProtocol"] == "HTTP"
                and current["protocolConfiguration"].get("port", 8080) == 8080
                and current["protocolConfiguration"].get("path", "/invocations") == "/invocations"
            )
            if not same_settings:
                current = self.core.update_agent_runtime(agentRuntimeId=runtime_id, **runtime_options)
        else:
            current = self.core.create_agent_runtime(agentRuntimeName=RUNTIME_NAME, **runtime_options)

        runtime_id = current["agentRuntimeId"]
        runtime_version = current["agentRuntimeVersion"]
        runtime = self.ready_core(
            lambda: self.core.get_agent_runtime(agentRuntimeId=runtime_id, agentRuntimeVersion=runtime_version),
            "released runtime", "agentRuntimeVersion", runtime_version,
        )
        return runtime

    def release_endpoint(self, runtime):
        runtime_id = runtime["agentRuntimeId"]
        runtime_version = runtime["agentRuntimeVersion"]

        def read_endpoint():
            return self.core.get_agent_runtime_endpoint(agentRuntimeId=runtime_id, endpointName=ENDPOINT)

        try:
            existing_endpoint = read_endpoint()
        except self.core.exceptions.ResourceNotFoundException:
            existing_endpoint = None
        if existing_endpoint is not None and existing_endpoint["status"] in {"CREATING", "UPDATING"}:
            existing_endpoint = self.ready_core(read_endpoint, f"endpoint {ENDPOINT}", "liveVersion")

        if not self.rollback_file.exists():
            previous_stack = self.web_stack()
            previous_web = None
            if previous_stack is not None:
                prior_template = self.cloudformation.get_template(
                    StackName=WEB_STACK, TemplateStage="Original"
                )["TemplateBody"]
                previous_web = {
                    "template": json.loads(prior_template) if isinstance(prior_template, str) else prior_template,
                    "parameters": [
                        {"ParameterKey": item["ParameterKey"], "ParameterValue": item["ParameterValue"]}
                        for item in previous_stack["Parameters"]
                    ],
                }
            rollback = {
                "account": self.account,
                "region": self.region,
                "web_stack": WEB_STACK,
                "web": previous_web,
                "runtime_id": runtime_id,
                "endpoint": ENDPOINT,
                "endpoint_version": existing_endpoint.get("liveVersion") if existing_endpoint else None,
            }
            self.rollback_file.write_text(json.dumps(rollback, indent=2) + "\n", encoding="utf-8")
        print(f"Previous deployment: {self.rollback_file}")

        if existing_endpoint is None:
            self.core.create_agent_runtime_endpoint(
                agentRuntimeId=runtime_id, name=ENDPOINT, agentRuntimeVersion=runtime_version
            )
        elif existing_endpoint.get("liveVersion") != runtime_version or existing_endpoint["status"] != "READY":
            self.core.update_agent_runtime_endpoint(
                agentRuntimeId=runtime_id, endpointName=ENDPOINT, agentRuntimeVersion=runtime_version
            )

        endpoint = self.ready_core(read_endpoint, f"endpoint {ENDPOINT}", "liveVersion", runtime_version)
        print(f"Endpoint {ENDPOINT}: READY on version {endpoint['liveVersion']}")
        return endpoint

    def deploy_chocnut(self, repository, image_uri, secret_name, *, model=""):
        secret_arn = self.openrouter_secret(secret_name)
        role_arn = self.runtime_role(repository, secret_arn)
        runtime = self.deploy_runtime(image_uri, role_arn, secret_arn, model)
        endpoint = self.release_endpoint(runtime)
        print(f"AgentCore runtime: {runtime['agentRuntimeArn']} (version {runtime['agentRuntimeVersion']})")
        return runtime, endpoint

    def test_chocnut(self, runtime):
        invoker = self.session.client(
            "bedrock-agentcore", config=Config(read_timeout=120, retries={"total_max_attempts": 1})
        )
        response = invoker.invoke_agent_runtime(
            agentRuntimeArn=runtime["agentRuntimeArn"],
            qualifier=ENDPOINT,
            runtimeSessionId=str(uuid4()),
            contentType="application/json",
            accept="application/json",
            payload=json.dumps({"messages": [{
                "role": "user",
                "text": "Which project uses LangGraph? Search the portfolio catalog and give the source link.",
            }]}).encode(),
        )
        with closing(response["response"]) as stream:
            if response["statusCode"] != 200:
                raise RuntimeError(f"AgentCore invocation returned HTTP {response['statusCode']}.")
            reply = json.loads(stream.read())["reply"]

        if "https://github.com/strawcas/undercover" not in reply:
            raise RuntimeError("Chocnut responded without the expected UnderCover source link.")
        print(reply)

    def deploy_web_stack(self, template, parameters):
        args = {
            "StackName": WEB_STACK,
            "TemplateBody": json.dumps(template),
            "Parameters": parameters,
            "Capabilities": ["CAPABILITY_IAM"],
            "Tags": [{"Key": "Project", "Value": "strawcas-portfolio"}],
        }
        stack = self.web_stack()
        if stack is None:
            self.cloudformation.create_stack(**args)
            waiter = "stack_create_complete"
        else:
            status = stack["StackStatus"]
            if status not in {"CREATE_COMPLETE", "UPDATE_COMPLETE", "UPDATE_ROLLBACK_COMPLETE"}:
                raise RuntimeError(f"{WEB_STACK} is {status}. Check CloudFormation Events before continuing.")
            try:
                self.cloudformation.update_stack(**args)
            except ClientError as exc:
                if exc.response["Error"]["Code"] == "ValidationError" and "No updates are to be performed" in str(exc):
                    return stack
                raise
            waiter = "stack_update_complete"
        self.cloudformation.get_waiter(waiter).wait(
            StackName=WEB_STACK, WaiterConfig={"Delay": 10, "MaxAttempts": 90}
        )
        return self.web_stack()

    def deploy_website(self, web_image, runtime, endpoint):
        with ZipFile(self.bundle) as source:
            web_template = json.loads(source.read("deploy/web-lambda.json"))

        parameters = {
            "WebImage": web_image,
            "AgentRuntimeArn": runtime["agentRuntimeArn"],
            "AgentEndpointArn": endpoint["agentRuntimeEndpointArn"],
            "AgentEndpoint": ENDPOINT,
        }
        web_parameters = [
            {"ParameterKey": key, "ParameterValue": value} for key, value in parameters.items()
        ]
        deployment = self.deploy_web_stack(web_template, web_parameters)
        return next(
            output["OutputValue"] for output in deployment["Outputs"] if output["OutputKey"] == "StagingUrl"
        ).rstrip("/")

    def check_website(self, site_url):
        for route in ("/healthz", "/", "/projects", "/chat", "/sphere", "/testing"):
            url = f"{site_url}{route}"
            with urlopen(url, timeout=60) as result:
                if result.status != 200 or result.url != url:
                    raise RuntimeError(f"Unexpected response for {url}: {result.status} at {result.url}")
                print(f"{result.status} {route}")

        audio_request = Request(f"{site_url}/song.mp3", headers={"Range": "bytes=0-1023"})
        with urlopen(audio_request, timeout=60) as result:
            if result.status != 206 or len(result.read()) != 1024:
                raise RuntimeError("The audio range request did not return the requested bytes.")
            print("206 /song.mp3")

    def record_release(self, site_url, web_image, agent_image, runtime):
        release_file = self.artifacts / f"{self.record_name}-release.json"
        release = {
            "git_revision": self.revision,
            "origin": site_url,
            "web_stack": WEB_STACK,
            "web_image": web_image,
            "runtime_arn": runtime["agentRuntimeArn"],
            "endpoint": ENDPOINT,
            "runtime_version": runtime["agentRuntimeVersion"],
            "image": agent_image,
        }
        release_file.write_text(json.dumps(release, indent=2) + "\n", encoding="utf-8")
        print(f"Release identifiers: {release_file}")

    def restore_website(self):
        previous_web = json.loads(self.rollback_file.read_text(encoding="utf-8"))["web"]
        if previous_web is None:
            print("This was the first Lambda deployment. There is no earlier website to restore.")
            return
        self.deploy_web_stack(previous_web["template"], previous_web["parameters"])
