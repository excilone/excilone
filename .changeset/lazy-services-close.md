---
"@excilone/core": minor
---

Add `createService({ using, init, dispose })` for lazily initialized, typed resources. Local services share instances by the identities of their bindings and stay open through the whole resolution. They are disposed in reverse dependency order, even when initialization or a task fails.

Register global services with `createContainer({ services })` to share them across resolutions. `container.close()` and `await using` wait for active resolutions and then dispose the container's services.

Observe initialization and cleanup failures with `Service.onInitError()` and `Service.onDisposeError()`. A consuming task (or the final `Result`) can recover initialization failures via `mapError()`. Cleanup failures are reported separately and do not interrupt disposal of other services.
