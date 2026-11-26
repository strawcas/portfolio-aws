# Python Portfolio Migration Plan

Migrate the portfolio to Python 3.12, FastAPI, Uvicorn, and server-rendered Jinja2. Use the current Next.js site as the reference for content, URLs, appearance, and interactions. Ship the Python site and its compiled browser assets in one Docker container on AWS Elastic Beanstalk. [Conversion requirements](CONVERT_PYTHON.md)

## Phase 1 — Capture the Next.js baseline

- [x] Capture `/` and `/projects` at 1440, 768, 390, and 320 pixels. Include the hero, footer, archive grid, and an open project disclosure.
- [x] Record all four page URLs, page titles, descriptions, heading levels, homepage section order, and fragment links.
- [x] Inventory public asset URLs, including case-sensitive filenames, paths with spaces, and the Next.js favicon and app icon.
- [x] Record floating navigation, scroll progress, the magnetic button, disclosure behavior, music playback during navigation between pages, and motion on `/sphere` and `/testing`.

**Complete when** the screenshots and inventory are available for comparison with the Python preview.

The [capture commands](../README.md#local-development) reproduce the paired screenshots and route inventories under `.portfolio-checks/next/` and `.portfolio-checks/python/`. The Next.js run showed floating navigation after the header left the viewport, scroll progress, magnetic movement on a fine pointer, keyboard-operated disclosures, and uninterrupted audio from the homepage to the archive. The sphere responded to drag, and shooting stars appeared and removed themselves.

## Phase 2 — Set up the Python application

- [x] Add a Python 3.12 project with locked FastAPI, Jinja2, and Uvicorn dependencies.
- [x] Set up the Uvicorn entry point, shared Jinja2 layout, and route handlers for `/`, `/projects`, `/sphere`, and `/testing`. Run the Python preview on a separate local port from Next.js.
- [x] Serve compiled CSS, browser modules, and local fonts from a dedicated static path. Map published `public/` files and icons to their original root-relative URLs.
- [x] Add `GET /healthz` with a lightweight HTTP 200 response when the application is ready. Check that unknown routes and missing assets return 404.

**Complete when** a clean local setup starts the preview and serves the four route shells, health endpoint, and public files.

## Phase 3 — Port content, templates, and styles

- [x] Use `src/_data/projects.json` as the source for a single version-controlled catalog. Preserve order, IDs, copy, stacks, details, artwork, alternative text, and external URLs.
- [x] Convert `src/_data/contact.js` to version-controlled JSON for email, GitHub, LinkedIn, and resume links. Validate both JSON files at startup while accepting optional project fields and empty catalogs.
- [x] Recreate the hero, skills, experience, featured projects, about, and contact/footer in that order. Keep `#top`, `#skills`, `#experience`, `#projects`, `#about`, and `#contact`. Point **Explore my work** to `#projects` and keep archive links to `/` and `/#contact`.
- [x] Share a project card partial. Show up to three featured cards in catalog order on `/`, with the first card wide. Show every project in catalog order in the regular grid on `/projects`. Use `h3` for homepage card headings and `h2` for archive card headings.
- [x] Preserve screenshots or fallback artwork, meaningful image alternatives, optional details and links, and empty states. Use native `details` and `summary` for **Inside the build**.
- [x] Port `src/app/globals.css` and the existing CSS Modules to shared styles and scoped classes. Configure Tailwind to scan Jinja templates and browser scripts. Serve Montserrat, Geist, and Geist Mono locally with their licenses and existing font scopes. [Design guide](DESIGN.md#layout-and-surfaces)

**Complete when** both main pages render their full content and responsive layouts, and links and project disclosures work before JavaScript initializes.

## Phase 4 — Port browser interactions and demos

- [x] Move `Header.jsx`, `Navigation.jsx`, `PortfolioMotion.jsx`, and `MagneticButton.jsx` behavior to browser modules. Reuse GSAP and ScrollTrigger where they carry over existing effects. Match floating navigation visibility, scroll progress, and the magnetic button’s fine-pointer behavior.
- [x] Preserve keyboard access and visible focus. Respect `prefers-reduced-motion` for smooth scrolling, entrance effects, and decorative motion.
- [x] Add the player to `/` and `/projects` with the existing cover and **trees for the wood** by Amie Blu. Support visitor-initiated playback, pause, and looping. Sync the visible and accessible state to audio events and match the recorded behavior when navigating between pages.
- [x] Port `ParticleSphere.jsx` to Three.js on `/sphere`. Port `ShootingStar.jsx` and `useShootingStar.js` to browser JavaScript on `/testing` and reuse the effect on the homepage where appropriate. Verify sphere pointer interaction, shooting-star creation and cleanup, and usable rendering with reduced motion.

**Complete when** the main page interactions and both demos reproduce the recorded behavior in the Python preview.

## Phase 5 — Verify the Python site locally

- [x] Automate checks for the four page routes, recorded metadata and heading hierarchy, `/healthz` returning 200, and unknown routes returning 404.
- [x] Assert homepage and archive card IDs against the catalog. Exercise fewer than three featured projects, an empty catalog, and omitted optional fields. Verify fragment links, archive navigation, contact links, and demo and source destinations.
- [x] Verify the original resume, artwork, logo, portrait, favicon, and music URLs, including encoded filenames with spaces. Check content types, audio byte-range playback, and same-origin font loads.
- [x] Compare both main pages against the screenshots at all four widths. Check typography, spacing, timeline, cards, portrait, and mobile clearance between floating controls, the footer, and device safe areas.
- [x] Check keyboard navigation, visible focus, disclosures, floating navigation, scroll progress, the magnetic button, and music playback, pause, and looping. Repeat with reduced motion and smoke-test both demos.
- [x] Update the README with Python setup, asset build, local run, and project and contact editing instructions.

**Complete when** the automated and browser checks pass locally and the README supports a fresh setup.

The route inventories matched on titles, descriptions, rendered heading hierarchy, section order, fragment links, and public asset paths. The screenshot comparison covered the hero, timeline, featured cards, portrait, footer, archive grid, and open disclosures at all four widths.

## Phase 6 — Verify the Docker build on AWS staging

- [x] Build Tailwind and JavaScript assets in a Docker build stage. Copy the compiled assets, templates, JSON, and public media into a Python 3.12 runtime image and run Uvicorn on the exposed port. [AWS Docker deployment guide](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/single-container-docker-configuration.html)
- [x] Build and smoke-test the production image locally.
- [ ] Deploy the verified source bundle to an Elastic Beanstalk Docker staging environment.
- [ ] Configure the staging hostname and a valid certificate. For a load-balanced environment, configure the HTTPS listener and set the default process health check path to `/healthz`. Verify proxy and port configuration. [AWS HTTPS configuration](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/configuring-https.html) · [AWS Application Load Balancer configuration](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/environments-cfg-alb.html)
- [ ] Rerun the Phase 5 route, asset, and browser checks over staging HTTPS. Review application and proxy logs.

**Complete when** Elastic Beanstalk reports a healthy environment and the staging build passes the HTTPS checks.

The Linux image passed the same browser and HTTP smoke checks as the local Python preview. Staging still needs the portfolio's AWS environment, hostname, and certificate.

## Phase 7 — Switch production traffic and retire Next.js

- [x] Include the shared Chocnut launcher, `/chat`, and `POST /api/chat` in FastAPI at cutover. Verify GPT Luna on staging as part of the chatbot release checklist. [Chocnut release checklist](CHATBOT_PLAN.md#phase-7--stage-and-release)
- [ ] Record the previous working deployment and how to restore production traffic. Switch traffic after staging passes and the Chocnut decision is recorded.
- [ ] Verify production HTTPS, `/healthz`, both main pages, both demos, the resume, and audio playback. Restore traffic to the previous deployment if these checks fail.
- [ ] Remove the Next.js build and runtime files after the rollback window closes.

**Complete when** the Python site has passed production checks and Next.js has been retired after the rollback window.

The Python preview includes Chocnut's launcher and chat routes. Verify the configured GPT Luna connection on AWS staging before switching production traffic.
