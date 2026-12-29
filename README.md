# Manuja Medhankara

An Astro portfolio with a static project archive. Use Node.js 22.22.3 or later (see `.nvmrc`).

```sh
npm ci
npm run dev
```

Run `npm run check` for type diagnostics, `npm run build` to generate the site in `dist/`, and `npm run preview` to serve that build locally.

## Editing the portfolio

- Update the profile, networks and skills in `src/data/site.ts`.
- Add projects to `src/data/projects.ts`. Keep each slug unique and stable. The first three featured entries appear on the homepage. Use a null link for a private or upcoming project.
- The archive, project pages, structured metadata and plain text summary all read that data at build time. The archive accepts a category query parameter and supports browser history.
- The supplied portrait lives in `src/assets/profile.jpg`. The decorative lettering is a separate SVG in `Hero.astro`. Replace `public/share.jpg` with a new desktop homepage capture when changing the introduction.
- The layout owns site navigation, metadata, local fonts and the contact footer. Page components own their styles. Shared typography, colors, focus states and breakpoints live in `src/styles/global.css`.
- The design-taste-frontend runtime in `public/assets/` handles the navigation sheet, entrance and About text highlight. Keep custom styles and interactions in `src/`.

- Configure direct contact form delivery by setting `PUBLIC_CONTACT_FORM_ENDPOINT` to a Formspree URL (or another `https://` form endpoint) as a GitHub Actions repository variable (**Settings** → **Secrets and variables** → **Actions** → **Variables**) or in your local environment before `npm run build`. When unset, the form degrades to a prefilled `mailto:` fallback.

The production analytics tag only runs on manuja.dev. The existing GitHub Pages workflow deploys from main.
