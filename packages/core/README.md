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

Use `Token.default(value)` to supply a value only when no binding exists:

```ts
const Retries = createToken<number>().default('automatic' as const)
const retries = await resolve(Retries) // number | 'automatic'
```

The default widens the resolved type without changing which values can be
bound. An explicit binding still wins, including a binding to `undefined`.

## Container bindings

Set shared inputs once when creating a container, then pass request-specific
inputs to `resolve()`:

```ts
const container = createContainer({
  bindings: [DatabaseToken.bind(database)],
})

const result = container.resolve(Profile, {
  bindings: [RequestToken.bind(request)],
})
const profile = await result.get()
```

Bindings from `withBindings` override resolution bindings, which in turn
override the container's bindings. `resolve()` returns a deferred `Result`.
Each call to `Result.get()` starts a resolution with its own cache;
concurrent calls can share a database client without sharing task results.
The application owns any resources it binds to a container.
`createSyncContainer` accepts the same options.

## Error recovery

Register a handler on a task or a deferred `Result`. The handler's return type becomes
part of the resolved type:

```ts
const Count = createTask((): number => {
  throw new RangeError('Count unavailable')
})
  .mapError(Error, () => 'unknown' as const)
  .mapError(RangeError, () => 0)

const result = createContainer().resolve(Count).mapError(() => null)
const count = await result.get() // number | 'unknown' | null; here: 0
```

At each boundary, the handler for the closest matching error class wins,
regardless of registration order. `mapError(callback)` handles anything that
didn't match a class, including non-`Error` values. Handlers receive the
original failure, before any wrapping added by the resolver.

A task can recover its own failure or one propagated by a dependency. If no
task recovers the failure, the `Result` can return a fallback for that `get()`.
Mapped task variants share the original execution, including its failure, for
the same bindings. Each variant caches its own handler result or failure
separately. Unmapped consumers still receive the original failure, and only a
new resolution retries a failed execution. Like task factories, handler
results are awaited in async tasks and returned as-is in sync tasks.
`mapError()` and `default()` return configured copies.

## License

See [LICENSE](/LICENSE).
