# Hosting the web app · نشر تطبيق الويب

Nothing in this project publishes anything by itself. Hosting, and making the code public, are the owner's decisions.
The web app is the folder `dist/site/` made by `npm run build`: plain files (`index.html`, `sw.js`,
`manifest.webmanifest`, `icons/`, `.nojekyll`) that any static host can serve. It needs **HTTPS** for the offline
service worker (GitHub Pages gives HTTPS). It works at the site root or under a sub-path such as
`https://<user>.github.io/<repository>/`; a test serves it under a sub-path to check this.

## GitHub Pages, with GitHub Actions (recommended)

The site is built on GitHub from the source, so `dist/` never needs to be committed.

1. **Check locally first:** `npm ci`, then `npm run test:all` (needs Google Chrome installed). Everything should pass.
2. **Repository.** Create a repository on GitHub. With a free GitHub account, Pages works only on a **public**
   repository; a private repository needs a paid plan. Making it public is your decision.
3. **Commit and push the source.** In the project folder:
   ```
   git init                 # if not done yet
   git add .
   git commit -m "Home planner v3"
   git branch -M main
   git remote add origin https://github.com/<user>/<repository>.git
   git push -u origin main
   ```
   `node_modules/` and `dist/` should not be committed: add a `.gitignore` with these two lines first.
4. **Workflow.** Save the file below as `.github/workflows/pages.yml`, commit and push it. It builds the app, runs the
   calculation tests (the browser tests need Chrome and are left to step 1), and publishes `dist/site/`.
5. **Turn Pages on:** on GitHub, *Settings → Pages → Build and deployment → Source: GitHub Actions*. Then
   *Actions → Deploy web app to GitHub Pages → Run workflow* (or push again).
6. **Open** `https://<user>.github.io/<repository>/`. Load it once while online; it then works offline. In Chrome or
   Edge the address bar offers to install it as an app.
7. **Each new version:** push to `main`. Open pages see a prompt naming the old and new calculation versions and move
   to the new version only when the user chooses to reload.

```yaml
name: Deploy web app to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm run build
      - run: npm test
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist/site
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

The action versions above are the ones current when this was written; GitHub may have newer major versions. The
workflow has **not been run**: it was written for this project but not tried on GitHub's Linux machines.

## Without Actions: upload the built folder

Any static host (GitHub Pages from a branch, Netlify, Cloudflare Pages, your own server) can serve the contents of
`dist/site/` as they are. For GitHub Pages from a branch: put the **contents** of `dist/site/` (including the hidden
file `.nojekyll`) at the root of a branch such as `gh-pages`, then choose *Settings → Pages → Source: Deploy from a
branch → gh-pages, / (root)*.

## The single file

`dist/home-planner.html` needs no hosting: send the file, and it opens by double-click in a browser. It has no
service worker and no update prompt; a newer version is a newer file.

## Custom domain

Optional: *Settings → Pages → Custom domain*, and *Enforce HTTPS* on. The app uses relative paths only, so nothing in
it changes.
