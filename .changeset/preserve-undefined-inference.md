---
"@excilone/core": patch
---

Preserve `undefined` when inferring the result type of a unit. This keeps `undefined` in unions inferred for task dependencies, scoped units, and resolution results.
