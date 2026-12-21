import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import {
  createSyncTask,
  createTask,
  createToken,
  resolve,
  resolveSync,
  withBindings,
} from '../src/index.js'

describe('Token bindings', () => {
  it('injects the nearest binding and reuses the ancestor result after a shadow', () => {
    const Color = createToken<string>('color')
    const factory = vi.fn(({ color }: { color: string }) => color)
    const Paint = createSyncTask({ using: { color: Color }, factory })
    const Root = createSyncTask({
      using: {
        first: Paint,
        second: withBindings(Paint, [Color.bind('blue')]),
        third: Paint,
      },
      factory: ({ first, second, third }) => [first, second, third],
    })

    expect(resolveSync(Root, { bindings: [Color.bind('red')] })).toEqual([
      'red',
      'blue',
      'red',
    ])
    expect(factory).toHaveBeenCalledTimes(2)
  })

  it('ignores unrelated and fully shadowed tokens, including through async tasks', async () => {
    const Color = createToken<string>()
    const Size = createToken<number>()
    const colorFactory = vi.fn(async ({ color }: { color: string }) => color)
    const ReadColor = createTask({ using: { color: Color }, factory: colorFactory })
    const readPanel = vi.fn(({ shadow }: { shadow: string }) => shadow)
    const Panel = createTask({
      using: { shadow: withBindings(ReadColor, [Color.bind('local')]) },
      factory: readPanel,
    })
    const Root = createTask({
      using: {
        first: Panel,
        second: withBindings(Panel, [Color.bind('ignored'), Size.bind(20)]),
      },
      factory: ({ first, second }) => [first, second],
    })

    await expect(resolve(Root)).resolves.toEqual(['local', 'local'])
    expect(colorFactory).toHaveBeenCalledTimes(1)
    expect(readPanel).toHaveBeenCalledTimes(1)
  })

  it('still tracks a token when only one of several branches shadows it', () => {
    const Color = createToken<string>()
    const ReadColor = createSyncTask({
      using: { color: Color },
      factory: ({ color }) => color,
    })
    const Panel = createSyncTask({
      using: { local: withBindings(ReadColor, [Color.bind('local')]), outer: ReadColor },
      factory: ({ local, outer }) => `${local}/${outer}`,
    })
    const Root = createSyncTask({
      using: {
        first: withBindings(Panel, [Color.bind('one')]),
        second: withBindings(Panel, [Color.bind('two')]),
      },
      factory: ({ first, second }) => [first, second],
    })
    expect(resolveSync(Root)).toEqual(['local/one', 'local/two'])
  })

  it('keys the transitive cache by each installed binding instead of its value', () => {
    const Value = createToken<object>()
    const binding = Value.bind({})
    const factory = vi.fn(({ value }: { value: object }) => ({ value }))
    const Read = createSyncTask({ using: { value: Value }, factory })
    const Intermediate = createSyncTask({
      using: { read: Read },
      factory: ({ read }) => read,
    })
    const local = withBindings(Intermediate, [binding])
    const Root = createSyncTask({
      using: { original: Intermediate, local, repeatedLocal: local },
      factory: ({ original, local, repeatedLocal }) => ({
        original,
        local,
        repeatedLocal,
      }),
    })
    const result = resolveSync(Root, { bindings: [binding] })
    expect(result.original).not.toBe(result.local)
    expect(result.original.value).toBe(result.local.value)
    expect(result.local).toBe(result.repeatedLocal)
    expect(factory).toHaveBeenCalledTimes(2)
  })

  it('supports undefined and promise values as bindings', async () => {
    const Undefined = createToken<undefined>()
    const Deferred = createToken<Promise<number>>()
    const Task = createTask({
      using: { missingValue: Undefined, deferred: Deferred },
      factory: ({ missingValue, deferred }) => {
        expect(missingValue).toBeUndefined()
        expectTypeOf(deferred).toEqualTypeOf<Promise<number>>()
        expect(deferred).toBeInstanceOf(Promise)
        return deferred
      },
    })
    await expect(
      resolve(Task, {
        bindings: [Undefined.bind(undefined), Deferred.bind(Promise.resolve(7))],
      })
    ).resolves.toBe(7)
  })
})
