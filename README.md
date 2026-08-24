# alinssandu-prog.github.io

Personal portfolio site, built with React + Vite, hosted for free on GitHub Pages.

## Local development

```
npm install
npm run dev
```

## Deploy

Push to `main` — a GitHub Actions workflow (`.github/workflows/deploy.yml`) builds the site
and publishes it automatically. In the repo settings → Pages, source should be set to
**GitHub Actions**. Site is live at `https://alinssandu-prog.github.io`.

## Contact form

The contact form posts to Formspree (`src/components/Contact.jsx`). Submissions are emailed
to `alin.s.sandu@gmail.com`. To change the destination, create a new form at
[formspree.io](https://formspree.io) and swap the `action` URL.
