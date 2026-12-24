# Excilone

Dependency injection for JavaScript and TypeScript.

## Tasks and tokens

A task declares its dependencies by name. A token is a typed input supplied when
resolving a task, or locally for a branch of the dependency graph.

```ts
import { createTask, createToken, resolve, withBindings } from '@excilone/core'

const Name = createToken<string>().withTag('name')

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
not invalidate a task. Each call to `Token.bind()` creates a distinct binding
even when the value is identical. Reusing the same binding object across
scopes reuses the cached entry within that resolution.

`createTask` awaits async dependencies before passing them to its factory.
`createSyncTask` receives those dependencies as promises, regardless of which
container resolved the graph. If a sync task or a token supplies a promise as
its value, that promise remains intact when injected into a factory.

Pass a value to `createToken(value)` to set the token's base default and infer
its binding type. Use `Token.default(value)` to override the base default for
one variant when no binding exists:

```ts
const Retries = createToken(3).withTag('retries')
const AutomaticRetries = Retries.default('automatic' as const)

await resolve(Retries) // number; returns 3 without a binding
await resolve(AutomaticRetries) // number | 'automatic'; returns 'automatic' without a binding
```

An explicit binding wins over the latest variant default, which wins over the
base default. A variant default widens the resolved type without changing
which values can be bound. `null` and `undefined` are valid default and binding
values; `createToken(undefined)` has a default, whereas `createToken<T>()` does
not. With no binding or default, resolution throws `MissingBindingError`.

To label a token without a base default, replace `createToken<T>('tag')` with
`createToken<T>().withTag('tag')`. The argument to `createToken()` is now always
the base default.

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

## Services

A service is a unit with a lazy `init` and a `dispose` callback. `using`
declares the inputs to `init`, and `dispose` receives exactly the instance it
returned. Other units can consume a service through `using`.

```ts
import { createContainer, createService, createTask } from '@excilone/core'

const Database = createService({
  using: { config: DatabaseConfig },
  init: ({ config }) => connect(config.url),
  dispose: (db) => db.close(),
})
  .onInitError((error) => console.error('Database initialization failed', error))
  .onDisposeError((error) => console.error('Database shutdown failed', error))

const FindUsers = createTask({
  using: { db: Database },
  factory: ({ db }) => db.users.findAll(),
})

await using container = createContainer({
  bindings: [DatabaseConfig.bind(config)],
  services: [Database],
})

const users = await container.resolve(FindUsers).get()
```

- **Local services** are shared within one resolution by the identity of the
  service and the bindings it consumes. They stay open until that resolution
  finishes, and already-started work is awaited before cleanup. Do not return
  a local service, stream, or iterator that still needs it after `get()`.
- **Global services** are registered in `createContainer({ services })`, shared
  across that container's resolutions, and initialized using the container's
  bindings. Register the same configured service you use in `using`. A global
  service cannot depend on an unregistered service. `await container.close()`
  or `await using` waits for active resolutions, including local cleanup, before
  closing global services. Once closing starts, new `get()` calls are rejected.

Resolve service graphs with `createContainer()` or the standalone async
`resolve()`. A `createSyncTask` can still participate: it receives the
service as a promise. `init` and `dispose` may be synchronous or asynchronous.

`onInitError()` and `onDisposeError()` observe errors from their respective
callbacks. They accept an error class and a callback, or a catch-all callback,
and their return values are ignored. A consuming task can recover an
initialization error with `mapError()`; a `Result` can recover it if it reaches
`get()`. A failed initialization does not call `dispose`; the `init` callback
must release any partially acquired resources before failing.

Services that did initialize are disposed in reverse dependency order, even
when the resolution fails. Disposal failures do not stop the remaining cleanup.
They reject `get()` for local services or `close()` for globals, and are not
handled by `Result.mapError()`. Multiple disposal failures are reported in
an `AggregateError`; simultaneous resolution and cleanup failures are
preserved in a `SuppressedError`.

## License

See [LICENSE](/LICENSE).
