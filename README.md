# Portfolio

Personal portfolio site. Plain HTML, CSS and JavaScript: no build step, no dependencies.

## Run locally

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

## Edit content

Everything is in `index.html`, one `<section>` per part of the page. To add a project,
copy one of the `<article class="project">` blocks in the Projects section.

## Deploy (Vercel)

1. Push this folder to a GitHub repo.
2. On vercel.com, choose "Add New Project" and import the repo.
3. Framework preset: "Other". No build command, output directory is the repo root.
4. Every push to `main` redeploys automatically.
