import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { createSyncTask, createTask, resolve, resolveSync } from '../src/index.js'

describe('Tasks', () => {
  it('resolves a task without dependencies', () => {
    expect(resolveSync(createSyncTask(() => 'World'))).toBe('World')
  })

  it('infers named and symbol dependencies, including through nested tasks', () => {
    const age = Symbol('age')
    const Name = createSyncTask(() => 'Alice')
    const Age = createSyncTask(() => 30)
    const Human = createSyncTask({
      using: { name: Name, [age]: Age },
      factory: ({ name, [age]: ageValue }) => {
        expectTypeOf(name).toEqualTypeOf<string>()
        expectTypeOf(ageValue).toEqualTypeOf<number>()
        return `${name} (${ageValue})`
      },
    })
    const Greeting = createSyncTask({
      using: { human: Human },
      factory: ({ human }) => `Hello, ${human}!`,
    })

    expect(resolveSync(Greeting)).toBe('Hello, Alice (30)!')
  })

  it('uses own dependency keys without colliding with object prototype properties', () => {
    const Value = createSyncTask(() => 42)
    const Root = createSyncTask({
      using: { ['__proto__']: Value, constructor: Value },
      factory: (values) => [values.__proto__, values.constructor],
    })
    expect(resolveSync(Root)).toEqual([42, 42])
  })

  it('uses the task identity across aliases and branches, even for undefined', () => {
    const factory = vi.fn(() => undefined)
    const Value = createSyncTask(factory)
    const Left = createSyncTask({
      using: { value: Value },
      factory: ({ value }) => value,
    })
    const Root = createSyncTask({
      using: { left: Left, anotherValue: Value },
      factory: ({ left, anotherValue }) => [left, anotherValue],
    })

    expect(resolveSync(Root)).toEqual([undefined, undefined])
    expect(factory).toHaveBeenCalledTimes(1)
  })

  it('snapshots the dependency declaration at task creation', () => {
    const using = { value: createSyncTask(() => 1) }
    const Task = createSyncTask({ using, factory: ({ value }) => value })
    using.value = createSyncTask(() => 2)
    expect(resolveSync(Task)).toBe(1)
  })
})

describe('Mixed execution', () => {
  it('injects a shared async execution as a promise in sync tasks and a value in async tasks', async () => {
    const factory = vi.fn(async () => 7)
    const Value = createTask(factory)
    const Sync = createSyncTask({
      using: { first: Value, second: Value },
      factory: ({ first, second }) => {
        expectTypeOf(first).toEqualTypeOf<Promise<number>>()
        expect(first).toBeInstanceOf(Promise)
        expect(first).toBe(second)
        return first
      },
    })
    const Async = createTask({
      using: { fromSync: Sync, value: Value },
      async factory({ fromSync, value }) {
        expectTypeOf(fromSync).toEqualTypeOf<Promise<number>>()
        expectTypeOf(value).toEqualTypeOf<number>()
        expect(fromSync).toBeInstanceOf(Promise)
        return (await fromSync) + value
      },
    })

    await expect(resolve(Async)).resolves.toBe(14)
    expect(factory).toHaveBeenCalledTimes(1)
    await expect(resolveSync(Async)).resolves.toBe(14)
    expect(factory).toHaveBeenCalledTimes(2)
  })

  it('preserves a promise returned by a sync root', () => {
    const promise = Promise.resolve(10)
    expect(resolveSync(createSyncTask(() => promise))).toBe(promise)
  })
})
