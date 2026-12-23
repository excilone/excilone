---
"@excilone/core": minor
---

Add chainable `mapError()` handlers to tasks and deferred `Result` objects. The nearest matching error class takes precedence, with an optional catch-all callback. Handlers receive the original error and widen the result type with their return value.

**Migration:** replace `Task.onError()` with `Task.mapError()`. Replace `container.get(task)` with `container.resolve(task).get()`. Move `Container.onError()` handlers to `container.resolve(task).mapError(...).get()` to apply them to that result. `resolve()` on the container defers execution until `Result.get()` is called; the standalone `resolve()` and `resolveSync()` helpers still execute directly.

Task variants share the original execution, including failures, for the same effective binding identities. Each variant separately caches its handler's value or failure, so unmapped consumers still receive the original error. Distinct bindings keep failures separate even when their values are equal, and a new resolution can retry a failed execution.
