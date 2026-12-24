# @excilone/core

Typed dependency injection for JavaScript and TypeScript.

```sh
npm install @excilone/core
```

## Tasks and inputs

A task names the inputs it needs. Supply a value for a token when resolving a
task, or let the token provide its default.

```ts
import { createTask, createToken, resolve } from '@excilone/core'

const Name = createToken('World')
const Greeting = createTask({
  using: { name: Name },
  factory: ({ name }) => `Hello, ${name}!`,
})

await resolve(Greeting) // 'Hello, World!'
await resolve(Greeting, { bindings: [Name.bind('Alice')] }) // 'Hello, Alice!'
```

## Services

A service opens when a task needs it and closes when its owner finishes.

```ts
import { createContainer, createService, createTask } from '@excilone/core'

const Counter = createService({
  init: () => ({ value: 0 }),
  dispose: (counter) => { counter.value = 0 },
})
const Increment = createTask({
  using: { counter: Counter },
  factory: ({ counter }) => ++counter.value,
})

await using container = createContainer({ services: [Counter] })
await container.resolve(Increment).get() // 1
await container.resolve(Increment).get() // 2
```

See the [documentation](https://excilone.github.io/excilone/docs/core/) for the
guides, interactive examples, and API reference.

## License

[Apache-2.0](https://github.com/excilone/excilone/blob/main/LICENSE)
