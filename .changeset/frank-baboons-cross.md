---
"@excilone/http": minor
---

Introduce a typed HTTP adapter for Elysia. Define routes with request and response schemas, named Excilone dependencies, and an inferred handler signature. Each request supplies a typed `RequestToken` and gets an isolated resolution cache. Use `app.fetch` to serve requests in a Fetch-compatible runtime or to exercise a route in tests.
