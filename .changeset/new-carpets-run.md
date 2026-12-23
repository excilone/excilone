---
"@excilone/core": minor
---

Redesign dependency resolution around named dependencies, explicit scopes, and container bindings.

**Core migration:** replace `using: [User.as('user')]` with `using: { user: User }`. Supply token bindings through `resolve(task, { bindings })`, `container.resolve(task, { bindings }).get()`, or `withBindings(task, bindings)` for a single branch. `Token.bind()` now returns a binding rather than a unit. Containers accept shared bindings at creation; resolution and branch bindings can shadow them.

Tasks now share cached results and pending executions by the identities of the bindings they consume, including through other tasks. Returning to a parent scope restores access to its original results. Sync factories always receive async dependencies as promises; async factories receive their resolved values.
