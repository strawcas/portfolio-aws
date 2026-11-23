# Convert the portfolio to Python

Replace the Next.js application with a Python 3.12 web app. FastAPI will serve
the portfolio and its chat API, Jinja2 will render the pages, and **Chocnut** will
run as a Python agent that decides when to look up project evidence. The browser
will use HTML, CSS, and JavaScript for interactions and guest chat history. The
site, API, and agent will ship together as one deployable application.

Use the stack reference for package choices, local commands, and AWS
configuration. Follow the design and chatbot guides for the site's appearance
and Chocnut's behavior. [Tech stack](TECH_STACK.md) · [Design](DESIGN.md) ·
[Chocnut](CHATBOT.md)

## What moves

| Current Next.js feature                                           | Python target                                                                                                                                                             |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homepage and shared layout                                        | Jinja2 base template, homepage, and partials for the hero, skills, experience, projects, about, and contact                                                               |
| `/projects` and React project cards                               | Jinja2 archive and reusable card partial. Keep all projects in archive order and the first three featured projects on the homepage.                                       |
| `/chat`, `/sphere`, and `/testing`                                | Port the standalone chat and the two visual demos at their existing paths. Reuse the production chat API from `/chat`.                                                    |
| `src/_data/projects.json`, `contact.js`, and `chatbot-profile.js` | Checked-in `data/projects.json`, `data/contact.json`, and `data/profile.json`. The pages and agent share the same records.                                                |
| `public/`, CSS Modules, Tailwind, and Next.js fonts and images    | Reuse the assets, port the styles to plain CSS and compiled Tailwind, and serve local fonts and responsive images. Preserve existing public asset links or redirect them. |
| Floating Chocnut panel, music player, navigation, and motion      | Jinja2 markup with browser JavaScript for state and events. Preserve keyboard focus, labels, reduced motion, and mobile spacing.                                          |
| `POST /api/chat` and the Gemini SDK                               | FastAPI endpoint with the existing JSON contract and an in-process Python Chocnut agent backed by OpenRouter.                                                             |

## Chocnut's knowledge and tools

Load and validate the portfolio data at startup. Keep the agent's voice and
accuracy instructions in `agent/prompts.py`. Give every turn a concise profile
with Joseph's bio, skills, experience, and approved contact links. Full project
records come from the same catalog that renders the website.

- `search_projects(query)` matches project names, technologies, and descriptions.
  Return a short list of matching IDs, names, and excerpts.
- `get_project(project_id)` retrieves one project's verified description,
  implementation details, and available links. Unknown IDs return a clear
  missing result for the agent to handle.

FastAPI passes validated conversation messages to the agent. The LangGraph
workflow calls the model with the approved tools. The model may answer directly
from the profile or request a lookup. The graph validates and executes the tool,
returns the result to the model, and produces a plain-text reply. Cap the total
tool calls, model calls, and wall time per request. Keep the tools read-only and
bound to the local catalog.

For example, “Who is Joseph?” can use the profile. “Which project demonstrates
LangGraph?” should search the catalog and retrieve the best match before
answering from the documented work. If the catalog has no evidence, Chocnut
should say so. It should distinguish skills Joseph is learning from features
his projects demonstrate, and share only links present in the approved data.

## Guest sessions and chat API

- Store one active transcript in `sessionStorage` per tab so it survives
  refresh. **Remember this chat on this device** opts into `localStorage` so a
  returning visitor can resume in the same browser profile on the same site.
  If storage is unavailable, keep the conversation in memory for the page.
- Restore the transcript when the widget starts. On **Clear chat**, clear the
  visible chat and saved copies and discard any pending reply. Turning off
  Remember removes the persistent copy and keeps the active tab's session.
- Explain in the widget that the browser saves the history and recent messages
  are sent to the AI provider to generate replies. Keep FastAPI stateless
  across chats and the graph state scoped to each request. Render replies as
  plain text.
- Keep the current request shape `{ "messages": [{ "role": "user", "text": "..." }] }`
  and success response `{ "reply": "..." }`. Send at most the latest 19 messages
  from the browser. Accept 1–20 messages on the API, with up to 4,000 characters
  each, a nonblank final user message, and only `user` or `model` roles. Translate
  `model` to the provider's assistant role on the server. Only the server adds
  system instructions and tool results.
- Return a JSON error for invalid input or provider failure. Preserve HTTP 400
  for invalid messages, return 429 for application throttling, and handle
  provider timeouts and unavailability with a retryable 503. Keep the portfolio
  pages available when the chat provider is down.

## Migration order

1. **Set up the Python app.** Add the locked Python environment, FastAPI
   entry point, template/static setup, and `GET /healthz`. Record desktop and
   mobile baselines for the existing pages before editing their replacements.
2. **Move the content and pages.** Port the catalog, profile, and contact
   records. Render the homepage and archive, migrate assets and metadata, and
   port the three demo routes. Check project order, featured cards, home
   anchors, resume and contact links, and the dark theme at narrow widths.
3. **Build Chocnut.** Implement the LangGraph loop and the two catalog tools.
   Connect `POST /api/chat` and wire up the floating panel and standalone chat.
   Add guest session storage and check focus, loading, failure, and clear-chat
   behavior. Confirm the chosen OpenRouter model can call both tools.
4. **Verify locally and on AWS staging.** Test the API and agent with a stub
   model. Cover a profile answer, a project lookup, a follow-up, an unknown
   fact, invalid input, and a simulated provider outage. Run browser checks for
   mobile layout, navigation, music, and guest history. Smoke-test the container,
   health route, and one live Chocnut conversation over HTTPS on AWS.
5. **Cut over after parity checks pass.** Point the public hostname at the
   Python deployment, retain the previous deployment for rollback, and retire
   Next.js build files and dependencies once the new site is stable.

The migration is complete when existing pages and public assets work from the
Python deployment, Chocnut can demonstrate a grounded tool lookup and follow-up
conversation, and a visitor can resume or clear their chat without signing in.
