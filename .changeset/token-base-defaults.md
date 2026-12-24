---
"@excilone/core": minor
---

Allow `createToken(value)` to set a base default and infer the token's binding type. An explicit binding takes precedence over `Token.default()`, which in turn takes precedence over the base default. Both `null` and `undefined` are valid defaults, including `createToken(undefined)`.

**Migration:** the first argument to `createToken()` is now always a default value. Replace `createToken<T>('tag')` with `createToken<T>().withTag('tag')` to label a token without setting a default.
