# Joseph Gabriel Castro's portfolio

FastAPI and Jinja render the portfolio, project archive, and browser demos.
Tailwind and browser JavaScript are built with Node.js and served by the Python app.

## Local development

Use Python 3.12 with [uv](https://docs.astral.sh/uv/) and Node.js 24 with npm.

```bash
uv sync --locked
npm ci
npm run build:python
uv run --locked uvicorn python_portfolio.main:app --reload
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). Rebuild the browser
assets after editing templates, CSS, or browser JavaScript. Restart Uvicorn after
editing the JSON files so the app validates and reloads the content.

Run the server-side and browser checks from the repository root. Keep the preview
running for the browser tests.

```bash
uv run --locked python -m pytest
npx playwright install chromium
npm run test:browser
```

For a side-by-side comparison, run the Next.js baseline with
`npm run dev -- --port 3001`. Capture both versions with the same browser and
viewport settings.

```bash
node tests/capture-portfolio.mjs http://localhost:3001 next
node tests/capture-portfolio.mjs http://127.0.0.1:8000 python
```

The screenshots and inventories are saved to `.portfolio-checks/`.

## Run Chocnut locally

The FastAPI site includes the floating Chocnut launcher and a full-page chat at
`/chat`. Add `OPENROUTER_API_KEY` to your untracked `.env` file and start the app
with that file:

```bash
uv run --env-file .env --locked uvicorn python_portfolio.main:app --reload
```

`OPENROUTER_MODEL` is optional and defaults to `openai/gpt-6-luna`. Open
[Chocnut locally](http://127.0.0.1:8000/chat) and ask which project uses LangGraph.
Follow up with “Was that a course project?”, then reload and try **Clear chat**.
The automated tests simulate the provider and run without an API key.

The agent reads public profile facts from `src/_data/chatbot-profile.json` and uses
the same project catalog and contact data as the portfolio. Changes take effect
after restarting the app. See the [chat implementation and release checklist](docs/CHATBOT_PLAN.md)
for request limits and staging configuration.

## Adding projects

Edit `src/_data/projects.json`. Every object in this array renders a card on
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

Edit `src/_data/contact.json` to update the email address, GitHub and LinkedIn
profiles, or résumé URL used in the header and footer. Put résumé files under
`public/` and use the corresponding root-relative URL. Rebuild and redeploy the
container to publish changes to the catalog or contact details.

## Docker and Elastic Beanstalk

```bash
docker build -t portfolio-python:local .
docker run --rm -p 127.0.0.1:8000:8000 portfolio-python:local
```

The image serves Uvicorn on port 8000. Verify
[`GET /healthz`](http://127.0.0.1:8000/healthz) and run the browser suite
against the container.

Deploy an archive of the committed source to a load-balanced Elastic Beanstalk
Docker environment. Keep the Dockerfile and `.ebextensions/` at the archive
root. Elastic Beanstalk builds the image and proxies to port 8000. The default
process health check uses `/healthz`. Configure the staging DNS name and attach
its ACM certificate to the load balancer's HTTPS listener. [Docker source bundles](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/single-container-docker-configuration.html) · [HTTPS listeners](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/configuring-https-elb.html)

Set `PORTFOLIO_BASE_URL` to the staging HTTPS origin and rerun
`npm run test:browser`. Check the Elastic Beanstalk health dashboard and the
application and proxy logs. Follow the [Chocnut staging checklist](docs/CHATBOT_PLAN.md#phase-7--stage-and-release)
and the [migration plan](docs/CONVERT_PYTHON_PLAN.md#phase-7--switch-production-traffic-and-retire-nextjs)
for cutover and rollback.
