# Excilone HTTP

Define HTTP routes with Elysia schemas and resolve their dependencies with
`@excilone/core`. The adapter binds the incoming `Request` as `RequestToken` for
each resolution.

```ts
import { createContainer, createTask, createToken } from '@excilone/core'
import { createHttpApp, RequestToken, t } from '@excilone/http'

const AppName = createToken<string>()
const container = createContainer({
  bindings: [AppName.bind('Excilone')],
})
const CurrentPath = createTask({
  using: { request: RequestToken },
  factory: ({ request }) => new URL(request.url).pathname,
})

const app = createHttpApp({ container })

app.get('/hello/:name', {
  params: t.Object({ name: t.String() }),
  response: t.Object({ greeting: t.String(), path: t.String() }),
  using: { appName: AppName, path: CurrentPath },
  handler({ params }, { appName, path }) {
    return { greeting: `${appName} says hello to ${params.name}`, path }
  },
})

const response = await app.fetch(new Request('http://localhost/hello/Alice'))
```

Use `app.route(method, path, options)` for other HTTP methods. Route options
also accept `query` and `body` schemas. Elysia validates the request before
running dependencies, and uses the response schema to validate the returned
value. The handler's context, dependencies, and return type are checked by
TypeScript. Pass `app.fetch` to a server that accepts a Fetch handler or call it
directly in tests.
