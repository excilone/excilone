# Excilone

![Excilone](assets/banner.webp)

Excilone is a lightweight dependency injection library for JavaScript and
TypeScript. Compose tasks with named, typed dependencies, override inputs
within a scope, and manage resources across resolutions.

## Packages

| Package | Description | Documentation                                                   |
| --- | --- | --------------------------------------------------------------- |
| [`@excilone/core`](./packages/core) | Tasks, tokens, containers, and services. | [Guide and API reference](https://docs.excilone.net/docs/core/) |

Install the core package with `npm install @excilone/core`. The guide includes
worked examples, interactive demonstrations, and an explanation of the
resolver. Use the package's version selector to switch between the published
release and `next`.

## Development

The workspace uses Node.js 24 or later and pnpm.

```sh
pnpm install
pnpm test run
pnpm types:check
pnpm build
pnpm --filter @excilone/docs dev:site
```

See [apps/docs](./apps/docs) for documentation authoring and the GitHub Pages build.

## License

See [LICENSE](./LICENSE).
