# Python conversion requirements

Port the portfolio from Next.js and React to a Python web application. The
current portfolio is the reference for content, routes, appearance, and
browser behavior.

## Target stack

- Python 3.12, FastAPI, and Uvicorn serve the site. Jinja2 renders pages
  on the server. Tailwind CSS and browser JavaScript handle styling and
  interactions.
- The project archive and homepage use the same version-controlled project
  catalog. Project IDs, copy, technologies, details, images, and links use
  the existing data. Contact links also come from version-controlled JSON.
- The site runs in one Docker container on AWS Elastic Beanstalk. Pages
  and assets are available over HTTPS, and `GET /healthz` reports application
  health.

## Pages and content

- `/` keeps the hero, skills, experience, featured projects, about, and
  contact sections in their current order. Existing section anchors and
  the hero's **Explore my work** link continue to work.
- The homepage shows up to the first three featured projects in catalog
  order. `/projects` shows every project in that order. Cards show
  screenshots or fallback artwork and display project details, demo links,
  and source links when available.
- The project archive's links to home and contact resolve. Existing page
  titles, descriptions, and semantic heading levels are preserved.
- The existing public URLs for the resume PDF, project artwork, logo,
  portrait, favicon, and music files continue to resolve.
- `/sphere` and `/testing` retain the Three.js particle sphere and shooting-star
  demos at their existing URLs.

## Design and interactions

- The main pages match the existing typography, palette, layout, and spacing
  at desktop, tablet, and mobile widths. The site serves Montserrat, Geist,
  and Geist Mono locally. [Portfolio layout](DESIGN.md#layout-and-surfaces)
- Floating navigation, scroll progress, the magnetic hero button, and
  project disclosures behave as they do on the current site.
- The music player is available on the homepage and project archive, starts
  playback only when requested, and can play, pause, and loop the existing
  track. The player and floating navigation fit on mobile without covering
  the footer.
- Links and controls are keyboard accessible with visible focus. Project
  disclosures work with the keyboard, images retain meaningful alternative
  text, and page content and controls remain usable with reduced motion.
