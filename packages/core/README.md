# Excilone

Dependency injection for JavaScript and TypeScript.

## Tasks and tokens

A task declares its dependencies by name. A token is a typed input supplied when
resolving a task, or locally for a branch of the dependency graph.

```ts
import { createTask, createToken, resolve, withBindings } from '@excilone/core'

const Name = createToken<string>('name')

const Greeting = createTask({
  using: { name: Name },
  factory: ({ name }) => `Hello, ${name}!`,
})

const Greetings = createTask({
  using: {
    local: withBindings(Greeting, [Name.bind('Alice')]),
    original: Greeting,
  },
  factory: ({ local, original }) => [local, original],
})

await resolve(Greetings, { bindings: [Name.bind('World')] })
// ['Hello, Alice!', 'Hello, World!']
```

The nearest binding wins. Two bindings for the same token in one scope are an
error. During a resolution each task runs once per combination of binding
identities it uses, including tokens used transitively. Unrelated bindings do
not invalidate a task. Installing another binding creates a new identity even
when the value is identical, and returning to a parent scope reuses its entry.

`createTask` awaits async dependencies before passing them to its factory.
`createSyncTask` receives those dependencies as promises, regardless of which
container resolved the graph. If a sync task or a token supplies a promise as
its value, that promise remains intact when injected into a factory.

## Container bindings

Set shared inputs once when creating a container, then pass request-specific
inputs to `get()`:

```ts
const container = createContainer({
  bindings: [DatabaseToken.bind(database)],
})

const profile = await container.get(Profile, {
  bindings: [RequestToken.bind(request)],
})
```

Bindings from `withBindings` override resolution bindings, which in turn
override the container's bindings. Every call to `get()` has its own cache;
concurrent calls can share a database client without sharing task results.
The application owns any resources it binds to a container.
`createSyncContainer` accepts the same options.

## License

See [LICENSE](/LICENSE).
