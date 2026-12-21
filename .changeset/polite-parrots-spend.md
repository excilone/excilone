---
"@excilone/core": minor
---

Add chainable onError handlers to tasks and containers. The nearest matching error class takes precedence, with an optional catch-all callback. Recovery receives the original error, widens the result type, and reuses recovered task results within the resolution cache.
