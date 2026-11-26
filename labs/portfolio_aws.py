"""Deployment helpers used by the portfolio's AWS notebook."""

import json
import os
import shutil
import subprocess
import time
from contextlib import closing
from hashlib import file_digest
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
from uuid import uuid4
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from botocore.config import Config
from botocore.exceptions import ClientError

WEB_STACK = "portfolio-web-zip-staging"
RUNTIME_NAME = "portfolio_chocnut_zip_staging"
RUNTIME_ROLE_NAME = "portfolio-chocnut-zip-staging-runtime"
ENDPOINT = "staging"
PLATFORM_VERSION = "V2"
CHAT_QUESTION = "Which project uses LangGraph? Search the portfolio catalog and give the source link."
UNDERCOVER_LINK = "https://github.com/strawcas/undercover"
MIB = 1024 * 1024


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

        self.package_bucket = f"portfolio-packages-{self.account}-{self.region}"
        self.s3 = session.client("s3")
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

    def install_dependencies(self, source, target, platform, *extras):
        requirements = target.parent / f"{target.name}-requirements.txt"
        self.run(
            "uv", "export", "--quiet", "--locked", "--no-dev", "--no-hashes", "--no-emit-project",
            "--output-file", str(requirements), *extras, cwd=source,
        )
        self.run(
            "uv", "pip", "install", "--python-version", "3.12", "--python-platform", platform,
            "--only-binary", ":all:", "--no-deps", "--link-mode", "copy", "--target", str(target),
            "--requirements", str(requirements), cwd=source,
        )

    def write_package(self, folder, destination, *, unpacked_limit, zipped_limit=None):
        partial = folder.parent / destination.name
        size = 0
        with ZipFile(partial, "w") as archive:
            for path in sorted(folder.rglob("*")):
                relative_path = path.relative_to(folder)
                if not path.is_file() or "__pycache__" in relative_path.parts:
                    continue
                size += path.stat().st_size
                if size > unpacked_limit * MIB:
                    raise RuntimeError(f"{destination.name} exceeds {unpacked_limit} MiB unpacked.")
                entry = ZipInfo(relative_path.as_posix())
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                entry.compress_type = ZIP_DEFLATED
                with path.open("rb") as file, archive.open(entry, "w") as zipped_file:
                    shutil.copyfileobj(file, zipped_file)
        if zipped_limit is not None and partial.stat().st_size > zipped_limit * MIB:
            raise RuntimeError(f"{destination.name} exceeds {zipped_limit} MiB compressed.")
        partial.replace(destination)

    def build_packages(self):
        self.artifacts.mkdir(exist_ok=True)
        self.run("git", "archive", "--format=zip", f"--output={self.bundle}", self.revision)
        web_zip = self.artifacts / f"website-{self.revision}.zip"
        agent_zip = self.artifacts / f"chocnut-{self.revision}.zip"
        if not (web_zip.is_file() and agent_zip.is_file()):
            with TemporaryDirectory(dir=self.artifacts, prefix="build-") as directory:
                build = Path(directory)
                source = build / "source"
                with ZipFile(self.bundle) as bundle:
                    bundle.extractall(source)

                if not web_zip.is_file():
                    print("Building the website ZIP.")
                    npm = "npm.cmd" if os.name == "nt" else "npm"
                    self.run(npm, "ci", "--no-audit", "--no-fund", cwd=source)
                    self.run(npm, "run", "build", cwd=source)
                    web = build / "web"
                    self.install_dependencies(source, web, "x86_64-manylinux2014")
                    for folder in ("backend", "portfolio_shared", "public", "data", "frontend/dist"):
                        shutil.copytree(source / folder, web / folder)
                    self.write_package(web, web_zip, unpacked_limit=250)

                if not agent_zip.is_file():
                    print("Building the Chocnut ZIP.")
                    agent = build / "chocnut"
                    self.install_dependencies(source, agent, "aarch64-manylinux2014", "--extra", "agent")
                    for folder in ("agent", "portfolio_shared", "data"):
                        shutil.copytree(source / folder, agent / folder)
                    shutil.copy2(source / "runtime" / "main.py", agent / "main.py")
                    self.write_package(agent, agent_zip, unpacked_limit=750, zipped_limit=250)

        for package in (web_zip, agent_zip):
            print(f"{package.name} ({package.stat().st_size / MIB:.1f} MiB)")
        return web_zip, agent_zip

    def ensure_package_bucket(self):
        try:
            head = self.s3.head_bucket(Bucket=self.package_bucket, ExpectedBucketOwner=self.account)
        except ClientError as exc:
            if exc.response["Error"]["Code"] not in {"404", "NoSuchBucket", "NotFound"}:
                raise
            options = {}
            if self.region != "us-east-1":
                options["CreateBucketConfiguration"] = {"LocationConstraint": self.region}
            try:
                self.s3.create_bucket(Bucket=self.package_bucket, **options)
            except self.s3.exceptions.BucketAlreadyOwnedByYou:
                pass
        else:
            bucket_region = head.get("BucketRegion") or head["ResponseMetadata"]["HTTPHeaders"].get(
                "x-amz-bucket-region"
            )
            if bucket_region and bucket_region != self.region:
                raise RuntimeError(f"Deployment bucket is in {bucket_region}. Expected {self.region}.")

    def upload_package(self, package):
        self.ensure_package_bucket()
        with package.open("rb") as archive:
            digest = file_digest(archive, "sha256").hexdigest()
            key = f"releases/{digest}/{package.name}"
            archive.seek(0)
            try:
                self.s3.put_object(
                    Bucket=self.package_bucket, Key=key, Body=archive, ContentType="application/zip",
                    ServerSideEncryption="AES256", IfNoneMatch="*", ExpectedBucketOwner=self.account,
                )
            except ClientError as exc:
                if exc.response["Error"]["Code"] not in {"PreconditionFailed", "412"}:
                    raise
        return key

    def openrouter_secret(self, name, *, create=False):
        try:
            secret = self.secrets.describe_secret(SecretId=name)
        except self.secrets.exceptions.ResourceNotFoundException:
            if not create:
                raise RuntimeError(
                    f"Secret {name!r} was not found in {self.region}. See the OpenRouter step in the notebook."
                ) from None
            key = self.run(
                "node", "--env-file-if-exists=.env", "-p", 'process.env.OPENROUTER_API_KEY ?? ""',
                capture_output=True, text=True,
            ).stdout.strip()
            if not key:
                raise RuntimeError("Add OPENROUTER_API_KEY to the local .env or create the AWS secret.") from None
            try:
                self.secrets.create_secret(Name=name, SecretString=key)
            except self.secrets.exceptions.ResourceExistsException:
                pass
            secret = self.secrets.describe_secret(SecretId=name)
        prefix = f"arn:{self.partition}:secretsmanager:{self.region}:{self.account}:secret:"
        if not secret["ARN"].startswith(prefix):
            raise ValueError("Use a secret from this AWS account and Region.")
        if secret.get("DeletedDate"):
            raise RuntimeError("The OpenRouter secret is scheduled for deletion.")
        return secret["ARN"]

    def runtime_role(self, secret_arn):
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
            allow(["s3:GetObject"], f"arn:{self.partition}:s3:::{self.package_bucket}/releases/*"),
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

    def deploy_runtime(self, package_key, role_arn, secret_arn, model):
        runtime_environment = {
            "AGENTCORE_OPENROUTER_SECRET_ID": secret_arn,
            "AGENTCORE_HOST": "0.0.0.0",
        }
        if model:
            runtime_environment["OPENROUTER_MODEL"] = model

        runtime_options = {
            "agentRuntimeArtifact": {
                "codeConfiguration": {
                    "code": {"s3": {"bucket": self.package_bucket, "prefix": package_key}},
                    "runtime": "PYTHON_3_12",
                    "entryPoint": ["main.py"],
                },
            },
            "roleArn": role_arn,
            "networkConfiguration": {"networkMode": "PUBLIC"},
            "protocolConfiguration": {"serverProtocol": "HTTP", "port": 8080},
            "environmentVariables": runtime_environment,
            "platformVersion": PLATFORM_VERSION,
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
                and current.get("platformVersion") == PLATFORM_VERSION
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

    def record_rollback(self, previous_stack, *, runtime_id=None, previous_endpoint=None):
        if self.rollback_file.exists():
            rollback = json.loads(self.rollback_file.read_text(encoding="utf-8"))
        else:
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
            }

        if runtime_id is not None and "runtime_id" not in rollback:
            rollback.update(
                runtime_id=runtime_id,
                endpoint=ENDPOINT,
                endpoint_version=previous_endpoint.get("liveVersion") if previous_endpoint else None,
            )
        self.rollback_file.write_text(json.dumps(rollback, indent=2) + "\n", encoding="utf-8")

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

        self.record_rollback(self.web_stack(), runtime_id=runtime_id, previous_endpoint=existing_endpoint)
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

    def deploy_chocnut(self, agent_zip, secret_name, *, model="", create_secret=False):
        secret_arn = self.openrouter_secret(secret_name, create=create_secret)
        package_key = self.upload_package(agent_zip)
        role_arn = self.runtime_role(secret_arn)
        runtime = self.deploy_runtime(package_key, role_arn, secret_arn, model)
        endpoint = self.release_endpoint(runtime)
        print(f"AgentCore {runtime['platformVersion']} runtime: {runtime['agentRuntimeArn']}")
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
                "text": CHAT_QUESTION,
            }]}).encode(),
        )
        with closing(response["response"]) as stream:
            if response["statusCode"] != 200:
                raise RuntimeError(f"AgentCore invocation returned HTTP {response['statusCode']}.")
            reply = json.loads(stream.read())["reply"]

        if UNDERCOVER_LINK not in reply:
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

    def deploy_website(self, web_zip, runtime=None, endpoint=None):
        with ZipFile(self.bundle) as source:
            web_template = json.loads(source.read("deploy/web-lambda.json"))

        if (runtime is None) != (endpoint is None):
            raise ValueError("Provide both the runtime and the endpoint to connect Chocnut.")

        previous_stack = self.web_stack()
        self.record_rollback(previous_stack)
        previous_parameters = {
            item["ParameterKey"]: item["ParameterValue"]
            for item in (previous_stack or {}).get("Parameters", [])
        }
        parameters = {
            "PackageBucket": self.package_bucket,
            "WebPackageKey": self.upload_package(web_zip),
            "AgentRuntimeArn": previous_parameters.get("AgentRuntimeArn", ""),
            "AgentEndpointArn": previous_parameters.get("AgentEndpointArn", ""),
            "AgentEndpoint": previous_parameters.get("AgentEndpoint", ""),
        }
        if runtime is not None:
            parameters.update(
                AgentRuntimeArn=runtime["agentRuntimeArn"],
                AgentEndpointArn=endpoint["agentRuntimeEndpointArn"],
                AgentEndpoint=ENDPOINT,
            )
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

    def check_chat(self, site_url):
        request = Request(
            f"{site_url}/api/chat",
            data=json.dumps({"messages": [{"role": "user", "text": CHAT_QUESTION}]}).encode(),
            headers={"Content-Type": "application/json"},
        )
        with urlopen(request, timeout=60) as result:
            reply = json.load(result)["reply"]
        if UNDERCOVER_LINK not in reply:
            raise RuntimeError("The website chat responded without the expected UnderCover source link.")
        print(reply)

    def record_release(self, site_url, runtime):
        web_parameters = {
            item["ParameterKey"]: item["ParameterValue"] for item in self.web_stack()["Parameters"]
        }
        agent_package = runtime["agentRuntimeArtifact"]["codeConfiguration"]["code"]["s3"]
        release_file = self.artifacts / f"{self.record_name}-release.json"
        release = {
            "git_revision": self.revision,
            "origin": site_url,
            "web_stack": WEB_STACK,
            "web_package": f"s3://{self.package_bucket}/{web_parameters['WebPackageKey']}",
            "runtime_arn": runtime["agentRuntimeArn"],
            "endpoint": ENDPOINT,
            "runtime_version": runtime["agentRuntimeVersion"],
            "agent_package": f"s3://{agent_package['bucket']}/{agent_package['prefix']}",
        }
        release_file.write_text(json.dumps(release, indent=2) + "\n", encoding="utf-8")
        print(f"Release identifiers: {release_file}")

    def restore_website(self):
        previous_web = json.loads(self.rollback_file.read_text(encoding="utf-8"))["web"]
        if previous_web is None:
            print("This was the first Lambda deployment. There is no earlier website to restore.")
            return
        self.deploy_web_stack(previous_web["template"], previous_web["parameters"])
