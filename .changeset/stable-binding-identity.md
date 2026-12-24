---
"@excilone/core": minor
---

Reuse cached task results, failures, and local service instances across scopes in the same resolution when their effective bindings come from the same `Token.bind()` calls. Separate calls to `Token.bind()` still produce distinct bindings even when they bind the same value.
