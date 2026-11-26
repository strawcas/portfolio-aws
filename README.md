# Joseph Gabriel Castro's portfolio

Vite prerenders the React portfolio, project archive, chat, and browser demos.
FastAPI serves the build and public assets. Chocnut is a separate LangGraph
agent using LangChain, OpenRouter, and the Amazon Bedrock AgentCore SDK.

## Local development

Use Python 3.12 with [uv](https://docs.astral.sh/uv/) and Node.js 24 with npm.

```bash
npm ci
npm run dev
```

Open the URL printed by Vite, usually [http://127.0.0.1:5173](http://127.0.0.1:5173).
The command starts Vite, FastAPI on port 8000, and Chocnut on port 8080. The Python
services use the locked dependencies through `uv`. Press Ctrl+C to stop the
stack. Stop any running dev servers before rerunning `npm ci` on Windows so npm
can replace its native packages.

Use `npm run dev:frontend` to start just Vite. React components and CSS Modules
live in `frontend/src/components/`. The shared palette and local fonts are in
`frontend/src/styles/site.css`.

To check the prerendered site through FastAPI, stop the dev stack, then run
`npm run build` and `uv run --locked --extra agent uvicorn backend.main:app`.
Open [http://127.0.0.1:8000](http://127.0.0.1:8000).

Run the server-side and browser checks from the repository root after building.
By default Playwright starts FastAPI and the local AgentCore SDK with a stub
model on separate loopback ports. These checks use no provider key or AWS credentials.

```bash
npm run build
uv run --locked --extra agent python -m pytest
npx playwright install chromium
npm run test:browser
```

Capture the running site at the same desktop, tablet, and mobile viewports.

```bash
node e2e/capture-portfolio.mjs http://127.0.0.1:8000 react
```

The screenshots and inventories are saved to `.portfolio-checks/`.

## Run Chocnut locally

Add `OPENROUTER_API_KEY` to your untracked `.env` file before starting
`npm run dev`. Chocnut loads that file at startup. `OPENROUTER_MODEL` is optional
and defaults to `openai/gpt-6-luna`. Open
[Chocnut locally](http://127.0.0.1:5173/chat) and ask which project uses LangGraph.
Follow up with “Was that a course project?”, then reload and try **Clear chat**.
The launcher and the full page share bounded history in browser-tab storage.
FastAPI sends each turn over loopback to the SDK's `/invocations` endpoint.

The portfolio and agent use the same `data/` directory. Edit
`data/chatbot-profile.json` for the displayed skills, profile, and work
experience. Restart the dev stack after editing the data so Chocnut reloads
the facts. Rebuild React when checking the production preview. See
the request limits and deployment procedures. [Migration deployment](docs/MIGRATION_DEPLOYMENT.md)

## Adding projects

Edit `data/projects.json`. Every object in this array renders a card on
`/projects`, in the same order as the file. Set `"featured": true` to include a
project in the homepage's Projects section, which shows only the first three
featured entries in file order.

Copy this template into the array and replace its values (use a unique `id`):

```json
{
    "id": "my-project",
    "name": "My project",
    "category": "Web application",
    "description": "A short description of what the project does.",
    "stack": ["Next.js", "React"],
    "details": ["A feature or implementation detail."],
    "featured": false,
    "image": "",
    "imageAlt": "",
    "demoUrl": "",
    "githubUrl": ""
}
```

- `id`, `name`, and `description` are required. Use a unique, lowercase,
  hyphenated `id` such as `my-project`.
- `category`, `stack`, and `details` are optional. Empty or omitted lists are hidden.
- For a screenshot, put the file in `public/projects/` and set `image` to a path
  such as `/projects/my-project.png`. Set `imageAlt` to describe the screenshot.
  Leave `image` empty for the default cover; no image or icon imports are needed.
- Set `demoUrl` and/or `githubUrl` to full HTTPS URLs to show those links. Leave
  them empty or omit them to hide the buttons.
- The optional `icon` accepts `nextjs`, `react`, `flutter`, `php`, or `threejs`,
  as well as `javascript` and `python`, with a generic code icon as the default.
  The existing projects also use optional `artwork` values
  `alpine`, `subtrack`, and `gym` to retain their illustrations. Omit `artwork` on
  new entries to use the default cover. An `image` takes priority over `artwork`.
- Card numbers and the project count are automatic. An empty array (`[]`) shows
  an empty state. Keep the file valid JSON: double quotes and no trailing commas.

## Contact details

Edit `data/contact.json` to update the email address, GitHub and LinkedIn
profiles, or résumé URL used in the header and footer. Put résumé files under
`public/` and use the corresponding root-relative URL. Rebuild and redeploy the
container to publish changes to the catalog or contact details.

## Docker and Elastic Beanstalk

```bash
docker build -t portfolio-web:local .
docker run --rm -p 127.0.0.1:8000:8000 portfolio-web:local
```

The image serves Uvicorn on port 8000. Set `PORTFOLIO_BASE_URL` to the running
image's origin and run `npm run test:browser`. [Local health endpoint](http://127.0.0.1:8000/healthz)

Deploy an archive of the committed source to a load-balanced Elastic Beanstalk
Docker environment. Keep the Dockerfile and `.ebextensions/` at the archive
root. Elastic Beanstalk builds the image and proxies to port 8000. The default
process health check uses `/healthz`. Configure the staging DNS name and attach
its ACM certificate to the load balancer's HTTPS listener. [Docker source bundles](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/single-container-docker-configuration.html) · [HTTPS listeners](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/configuring-https-elb.html)

Create the runtime image and Elastic Beanstalk source bundle from the same
Git revision. Follow the staging, verification, and rollback procedure before
switching production traffic. [Migration deployment](docs/MIGRATION_DEPLOYMENT.md)
