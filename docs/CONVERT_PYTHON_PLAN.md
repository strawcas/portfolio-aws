# Python Portfolio Migration Plan

Migrate the portfolio to Python 3.12, FastAPI, Uvicorn, and server-rendered Jinja2. Use the current Next.js site as the reference for content, URLs, appearance, and interactions. Ship the Python site and its compiled browser assets in one Docker container on AWS Elastic Beanstalk. [Conversion requirements](CONVERT_PYTHON.md)

## 1. Capture the Next.js baseline

- Run Next.js and capture reference screenshots of `/` and `/projects` at 1440, 768, 390, and 320 pixels. Include the homepage at the hero and footer, the archive grid, and an open project disclosure.
- Record page titles, descriptions, headings, section order, and fragment links. Inventory public asset URLs, including case-sensitive filenames, paths with spaces, and the favicon and app icon supplied by Next.js. Record floating navigation, scroll progress, music behavior during navigation between pages, and the motion on `/sphere` and `/testing`.
- The conversion requirements leave Chocnut’s scope open. Decide how to handle the shared launcher, `/chat`, and `POST /api/chat` before production cutover. [Chatbot guide](CHATBOT.md)

## 2. Set up the Python application

- Add a Python 3.12 project with locked dependencies for FastAPI, Jinja2, and Uvicorn. Set up the application entry point, a shared page template, and route handlers for `/`, `/projects`, `/sphere`, and `/testing`. Run the Python preview on a separate port for side-by-side verification.
- Add `GET /healthz` with a lightweight HTTP 200 response when the application is ready. Load and validate the portfolio JSON at startup so malformed content fails before the deployment receives traffic. Accept existing optional values and empty catalog states.
- Serve compiled CSS, browser modules, and local fonts from a dedicated static path. Preserve the original root-relative URLs for `public/` files and the existing icons. Keep static file handling scoped to published assets and check that missing assets and unknown routes return 404.

## 3. Port the pages and content

- Use `src/_data/projects.json` as the source for one version-controlled catalog. Preserve record order, IDs, descriptions, stacks, details, artwork, alternative text, and external URLs. Convert `src/_data/contact.js` to version-controlled JSON for email, GitHub, LinkedIn, and resume links.
- Render the hero, skills, experience, featured projects, about, and contact/footer in that order on the homepage. Preserve `#top`, `#skills`, `#experience`, `#projects`, `#about`, and `#contact`. Link **Explore my work** to `#projects` and retain the archive links to `/` and `/#contact`.
- Share one project card partial. On `/`, filter featured records in catalog order, take up to three, and keep the first card wide. On `/projects`, render every record in order in the regular grid. Keep the homepage card headings at `h3` and archive card headings at `h2`. Preserve screenshots, fallback artwork, optional details and links, meaningful image alternatives, and the empty states.
- Port `src/app/globals.css` and the existing CSS Modules to shared styles and scoped classes. Configure the Tailwind build to scan Jinja templates and browser scripts. Serve Montserrat, Geist, and Geist Mono locally with their licenses and existing font scopes. Check the hero, section spacing, timeline, card grid, portrait, and floating control clearance against the baseline. [Design guide](DESIGN.md#layout-and-surfaces)

## 4. Port browser behavior

- Move the behavior in `Header.jsx`, `Navigation.jsx`, `PortfolioMotion.jsx`, and `MagneticButton.jsx` to browser modules. Preserve anchor navigation and visible focus. Reuse GSAP and ScrollTrigger where they carry over existing effects. Match when floating navigation appears, how scroll progress updates, and how the magnetic button responds to a fine pointer.
- Use native `details` and `summary` for **Inside the build**. Keep the page content, links, and disclosures usable before JavaScript initializes. Respect `prefers-reduced-motion` for smooth scrolling, entrance effects, and decorative motion.
- Add the shared player to `/` and `/projects` using the existing cover and track, **trees for the wood** by Amie Blu. Play after visitor activation, sync the visible and accessible control state to audio events, and support pause and looping. Match the recorded page-transition behavior and verify that mobile controls clear the footer and device safe areas.
- Port `ParticleSphere.jsx` to a Three.js browser module for `/sphere`. Port `ShootingStar.jsx` and `useShootingStar.js` to browser JavaScript for `/testing` and reuse the effect on the homepage where appropriate. Verify pointer interaction with the sphere, star creation and cleanup, and usable rendering with reduced motion.

## 5. Verify parity before deployment

| Area                | Acceptance check                                                                                                                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes and metadata | All four pages render at their existing paths with the recorded titles, descriptions, and heading levels. `GET /healthz` returns 200. Unknown routes return 404.                                                                                                                |
| Projects and links  | Assert homepage and archive card IDs against the catalog. Check the fewer-than-three, empty catalog, and optional-card-field cases. Verify section fragments, archive navigation, contact links, and demo and source link destinations.                                         |
| Assets              | Fetch the original resume, artwork, logo, portrait, favicon, and music URLs, including encoded filenames with spaces. Verify content types, audio byte-range playback, and same-origin font loads.                                                                              |
| Browser parity      | Compare both main pages with the baseline at all four widths. Exercise keyboard navigation, visible focus, disclosures, floating navigation, scroll progress, the magnetic button, play/pause/loop, and footer clearance. Repeat with reduced motion and smoke-test both demos. |

Automate route, catalog, and asset checks. Use browser checks for responsive layout and interactions. Update the README with Python setup, asset build, local run, and project and contact editing instructions when the replacement is ready.

## 6. Deploy to Elastic Beanstalk and cut over

- Build the Tailwind and JavaScript assets in a build stage and copy them with templates, JSON, and public media into a Python 3.12 runtime image. Run Uvicorn on the exposed container port. Build and smoke-test this same image locally before staging. [AWS Docker deployment guide](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/single-container-docker-configuration.html)
- Deploy to a staging Elastic Beanstalk Docker environment. Use a staging hostname and a valid certificate. For a load-balanced environment, use an HTTPS listener and set the default process health check path to `/healthz`. Verify the proxy and port configuration, run the parity checks over HTTPS, and inspect application and proxy logs. [AWS HTTPS configuration](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/configuring-https.html) · [AWS Application Load Balancer configuration](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/environments-cfg-alb.html)
- Record the previous working deployment and the steps to restore production traffic. Cut over after staging passes and the Chocnut disposition is recorded. Recheck production HTTPS, `/healthz`, both main pages, both demos, the resume, and audio playback. Restore the previous deployment if those checks fail. Remove the Next.js build and runtime files after the rollback window closes.
