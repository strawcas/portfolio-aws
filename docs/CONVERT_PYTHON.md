# Convert the portfolio to Python

Move the portfolio from Next.js and React to Python 3.12, FastAPI, and
server-rendered Jinja2. Use the current site as the baseline for layout,
content, URLs, and interactions. Keep Tailwind CSS and browser JavaScript
for the styling and behavior that run in the browser.

## What moves

| Current implementation                                    | Python implementation                                                                                                                                          |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next.js App Router and shared React layout                | FastAPI routes and a Jinja2 base template. Keep the homepage and archive at `/` and `/projects`.                                                               |
| JSX sections and project cards                            | Jinja2 partials for the hero, skills, experience, projects, about, and contact. Share one project card partial between the homepage and archive.               |
| Project JSON and JavaScript contact data                  | Load the existing project records and migrate the contact links to JSON. Keep project IDs, order, optional fields, and links.                                  |
| Global CSS, CSS Modules, and Tailwind                     | Reuse the CSS variables and Tailwind utilities. Convert CSS Modules to scoped class names and build Tailwind against the Jinja2 templates and browser scripts. |
| `next/font`, `next/image`, and `public/`                  | Serve local Montserrat, Geist, and Geist Mono fonts, plus responsive images and static media. Retain public asset URLs, including the resume download.         |
| React state and effects for navigation, motion, and audio | Port interactions to browser JavaScript. Reuse GSAP and ScrollTrigger and keep the music player on both main pages.                                            |
| `/sphere` and `/testing` visual demos                     | Render the existing paths with FastAPI and run the Three.js sphere and shooting stars in the browser.                                                          |

Use the design guide for typography, palette, and layout. Compare the result
with the running Next.js site at each step. [Portfolio layout](DESIGN.md#layout-and-surfaces)

## Migration order

1. **Record the current behavior.** Capture the homepage and project archive
   at desktop, tablet, and mobile widths. Record page titles, descriptions,
   section anchors, navigation behavior, and public asset paths.
2. **Set up FastAPI.** Add the Python project and `uv.lock`. Configure the
   Uvicorn entry point, Jinja2 templates, static file serving, and a
   `GET /healthz` endpoint. Run the Python site alongside Next.js during
   comparison.
3. **Port pages and assets.** Render the existing homepage sections in order
   and rebuild the archive from the same project catalog. Carry over the
   project artwork, portrait, logo, resume, fonts, favicon, and audio.
   Preserve the page metadata and heading hierarchy.
4. **Port browser interactions.** Recreate section links and scroll progress,
   floating navigation, the magnetic hero button, project disclosures, and
   visitor-initiated music playback. Port the visual demos and verify
   reduced-motion behavior and keyboard access on the main pages.
5. **Verify on AWS staging.** Package the Python app, templates, and built
   assets in one Docker image and run it on Elastic Beanstalk. Check the
   health endpoint and repeat the parity checks over HTTPS. Keep the current
   deployment available during staging and record how to roll back before
   promoting the Python build to production.

## Parity checks

- The homepage keeps its section order and shows up to the first three
  featured projects. The archive shows every project in catalog order.
  Screenshots, fallback artwork, project details, and available demo and
  source links work on both pages.
- The main pages match the existing layout and typography at desktop,
  tablet, and mobile widths. Section anchors, the archive's back-to-home
  link, contact links, and the resume download resolve.
- The player plays, pauses, and loops the existing track. Floating navigation
  and the player remain usable on mobile without covering the footer.
- Keyboard focus is visible, project disclosures respond to the keyboard,
  and the main content stays usable with reduced motion. Both visual demo
  URLs load their existing effects.
