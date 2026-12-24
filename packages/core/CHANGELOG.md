# @excilone/core

## 0.5.0

### Minor Changes

- 35bb08f: Add `createService({ using, init, dispose })` for lazily initialized, typed resources. Local services share instances by the identities of their bindings and stay open through the whole resolution. They are disposed in reverse dependency order, even when initialization or a task fails.

  Register global services with `createContainer({ services })` to share them across resolutions. `container.close()` and `await using` wait for active resolutions and then dispose the container's services.

  Observe initialization and cleanup failures with `Service.onInitError()` and `Service.onDisposeError()`. A consuming task (or the final `Result`) can recover initialization failures via `mapError()`. Cleanup failures are reported separately and do not interrupt disposal of other services.

- 239bfef: Redesign dependency resolution around named dependencies, explicit scopes, and container bindings.

  **Core migration:** replace `using: [User.as('user')]` with `using: { user: User }`. Supply token bindings through `resolve(task, { bindings })`, `container.resolve(task, { bindings }).get()`, or `withBindings(task, bindings)` for a single branch. `Token.bind()` now returns a binding rather than a unit. Containers accept shared bindings at creation; resolution and branch bindings can shadow them.

  Tasks now share cached results and pending executions by the identities of the bindings they consume, including through other tasks. Returning to a parent scope restores access to its original results. Sync factories always receive async dependencies as promises; async factories receive their resolved values.

- 4977fb5: Add chainable `mapError()` handlers to tasks and deferred `Result` objects. The nearest matching error class takes precedence, with an optional catch-all callback. Handlers receive the original error and widen the result type with their return value.

  **Migration:** replace `Task.onError()` with `Task.mapError()`. Replace `container.get(task)` with `container.resolve(task).get()`. Move `Container.onError()` handlers to `container.resolve(task).mapError(...).get()` to apply them to that result. `resolve()` on the container defers execution until `Result.get()` is called; the standalone `resolve()` and `resolveSync()` helpers still execute directly.

  Task variants share the original execution, including failures, for the same effective binding identities. Each variant separately caches its handler's value or failure, so unmapped consumers still receive the original error. Distinct bindings keep failures separate even when their values are equal, and a new resolution can retry a failed execution.

- 4977fb5: Add Token.default(value) to supply a typed fallback when no binding is present. A default shares the original token identity for bindings, and the resolved type includes its fallback value without changing the binding type.
- a1260e4: Reuse cached task results, failures, and local service instances across scopes in the same resolution when their effective bindings come from the same `Token.bind()` calls. Separate calls to `Token.bind()` still produce distinct bindings even when they bind the same value.
- a2c3854: Allow `createToken(value)` to set a base default and infer the token's binding type. An explicit binding takes precedence over `Token.default()`, which in turn takes precedence over the base default. Both `null` and `undefined` are valid defaults, including `createToken(undefined)`.

  **Migration:** the first argument to `createToken()` is now always a default value. Replace `createToken<T>('tag')` with `createToken<T>().withTag('tag')` to label a token without setting a default.

### Patch Changes

- a2c3854: Preserve `undefined` when inferring the result type of a unit. This keeps `undefined` in unions inferred for task dependencies, scoped units, and resolution results.

## 0.4.0

### Minor Changes

- 74ff73b: Rename `resolveUnit` to `resolve`
- 326cc10: Add `createSyncTask`, `createSyncContainer` and `resolveSync`
- 326cc10: Remove the type `InferReturnType`
- 74ff73b: Add containers with the `createContainer` function
- 326cc10: Add a sync (S) generic to available types

### Patch Changes

- 74ff73b: Fix the revalidation of `Task` when it indirectly depends on another dynamic `Task`.

## 0.3.0

### Minor Changes

- e514300: Remove `name` of Unit props to use the `as` function
- e514300: Add tags to unit identifiers
- e514300: Add symbols as valid keys
- e514300: Replace `declareToken` with `createToken`
- e514300: Add `bind` to Token to use instead of calling himself
- e514300: Rename the `UnitPayload` type to `CoreUnit`
- e514300: Rename Unit to Task and BaseUnit type to Unit
- 0ae31ab: Make `using` optional in units
- e514300: `createTask` can receive only a factory function

## 0.2.0

### Minor Changes

- c6ef9af: Add `ExciloneError` for error handling
- 54b822c: Add Tokens and Bindings to provide imperative data to Units

## 0.1.0

### Minor Changes

- 49f00db: Add basic package functionality with `createUnit` and `resolveUnit`.
