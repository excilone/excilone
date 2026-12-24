# Excilone documentation

```sh
pnpm install
pnpm --filter @excilone/docs dev:site
pnpm --filter @excilone/docs build:site
pnpm --filter @excilone/docs check:site
```

`build:site` builds the core used in the interactive demos, generates the
content and reference, prerenders the app, and checks the static output.
Only `dist/client` is deployed. During development, edits to application
components use HMR; restart `dev:site` after changing guides, comments, or tags
to regenerate the documentation. See [DESIGN.md](./DESIGN.md) for styling.

## Packages and releases

- Add packages and their public TypeScript entry points to `packages.json`.
- Write the working guide in `content/next/<package-id>/index.mdx` and sibling
  MDX files. Use `title`, `description`, and `order` for navigation and search.
- `next` comes from the current checkout. Stable API pages use the matching
  package release tag. Stable guides use the MDX in that tag, falling back to
  `content/releases/<package-id>/<version>` for the initial release that
  predates this site. The archive starts at the package's `firstVersion`.
- The build uses package tags; deployment also verifies that each tag's version
  is published on npm. A release without guides fails the build instead of
  silently substituting pages from `next`. Generated files are not committed.
- `main` and successful release runs refresh GitHub Pages. Configure the
  publishing source to **GitHub Actions**, then set the custom domain in Pages,
  point its DNS CNAME to `excilone.github.io`, and enable HTTPS. The Pages
  configuration supplies the origin and base path; locally these can be set
  with `VITE_DOCS_ORIGIN` and `DOCS_BASE_PATH`.
- Live demos on `next` use the workspace package; the `0.5.0` demos are pinned
  to the published package. Other release snapshots show the expected
  outcomes in text until their runtime version is added to the demo.
