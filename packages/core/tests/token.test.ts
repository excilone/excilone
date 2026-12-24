import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { MissingBindingError } from '../src/errors.js'
import {
  createSyncContainer,
  createSyncTask,
  createTask,
  createToken,
  resolve,
  resolveSync,
  withBindings,
} from '../src/index.js'

describe('Token defaults', () => {
  it('uses a base default unless a variant or the nearest binding overrides it', () => {
    const Value = createToken(5)
    const Variant = Value.default('variant')
    const Replaced = Variant.default(false)
    const container = createSyncContainer({ bindings: [Value.bind(10)] })
    const WithoutBinding = createSyncTask({
      using: { base: Value, variant: Variant, replaced: Replaced },
      factory: (values) => values,
    })

    expect(resolveSync(WithoutBinding)).toEqual({
      base: 5,
      variant: 'variant',
      replaced: false,
    })
    expect(container.resolve(WithoutBinding).get()).toEqual({
      base: 10,
      variant: 10,
      replaced: 10,
    })
    expect(
      container
        .resolve(withBindings(Replaced, [Value.bind(15)]), { bindings: [Value.bind(12)] })
        .get()
    ).toBe(15)
  })

  it('distinguishes omission from explicit null and undefined defaults', () => {
    expect(() => resolveSync(createToken<undefined>())).toThrow(MissingBindingError)
    expect(resolveSync(createToken(undefined))).toBeUndefined()
    expect(resolveSync(createToken(null))).toBeNull()

    const Value = createToken<number | null | undefined>(5)
    expect(resolveSync(Value.default(undefined))).toBeUndefined()
    expect(resolveSync(Value.default(null))).toBeNull()
    expect(
      resolveSync(Value.default(null), { bindings: [Value.bind(undefined)] })
    ).toBeUndefined()
    expect(
      resolveSync(Value.default(undefined), { bindings: [Value.bind(null)] })
    ).toBeNull()
  })

  it('keeps tag changes independent of binding and fallback identities', () => {
    const Untagged = createToken<number>()
    const Tagged = Untagged.withTag('count')
    expect(() => resolveSync(Untagged)).toThrow('token "Token"')
    expect(() => resolveSync(Tagged)).toThrow('token "count"')
    expect(resolveSync(Tagged, { bindings: [Untagged.bind(7)] })).toBe(7)
    expect(resolveSync(Untagged, { bindings: [Tagged.bind(8)] })).toBe(8)

    const Base = createToken('default')
    const Variant = Base.default(null)
    expect(resolveSync(Base.withTag('base'))).toBe('default')
    expect(resolveSync(Variant.withTag('variant'))).toBeNull()
    expect(
      resolveSync(Variant.withTag('variant'), { bindings: [Base.bind('bound')] })
    ).toBe('bound')
  })

  it('caches a base default separately from an explicit binding with the same value', () => {
    const Value = createToken(5)
    const factory = vi.fn(({ value }: { value: number }) => ({ value }))
    const Read = createSyncTask({ using: { value: Value }, factory })
    const Root = createSyncTask({
      using: {
        base: Read,
        bound: withBindings(Read, [Value.bind(5)]),
        baseAgain: Read,
      },
      factory: (values) => values,
    })

    const { base, bound, baseAgain } = resolveSync(Root)
    expect(base).toBe(baseAgain)
    expect(base).not.toBe(bound)
    expect(factory).toHaveBeenCalledTimes(2)
  })

  it('widens the result without changing the original token or its binding type', () => {
    const NumberToken = createToken<number>()
    const OptionalNumber = NumberToken.default('guest' as const)
    const value = resolveSync(OptionalNumber)

    expectTypeOf(value).toEqualTypeOf<number | 'guest'>()
    expectTypeOf(OptionalNumber.bind).parameter(0).toEqualTypeOf<number>()
    expect(value).toBe('guest')
    expect(() => resolveSync(NumberToken)).toThrow(MissingBindingError)
    expect(resolveSync(NumberToken, { bindings: [OptionalNumber.bind(10)] })).toBe(10)
    expect(resolveSync(OptionalNumber, { bindings: [NumberToken.bind(12)] })).toBe(12)
    expect(resolveSync(OptionalNumber.default(false))).toBe(false)
  })

  it('distinguishes a binding to undefined from an absent binding', () => {
    const Value = createToken<number | undefined>()
    const withDefault = Value.default(42)
    const container = createSyncContainer({ bindings: [Value.bind(undefined)] })

    expect(container.resolve(withDefault).get()).toBeUndefined()
    expect(resolveSync(Value.default(undefined))).toBeUndefined()
  })

  it('keeps two defaults and the unbound token distinct in the same resolution', () => {
    const Value = createToken<number>()
    const First = Value.default('first' as const)
    const Second = Value.default('second' as const)
    const Read = createSyncTask({
      using: { value: Value },
      factory: ({ value }) => value,
    }).mapError(MissingBindingError, () => null)
    const Root = createSyncTask({
      using: { first: First, second: Second, original: Read },
      factory: ({ first, second, original }) => ({ first, second, original }),
    })

    const result = resolveSync(Root)
    expectTypeOf(result).toEqualTypeOf<{
      first: number | 'first'
      second: number | 'second'
      original: number | null
    }>()
    expect(result).toEqual({ first: 'first', second: 'second', original: null })
    expect(resolveSync(Root, { bindings: [Value.bind(42)] })).toEqual({
      first: 42,
      second: 42,
      original: 42,
    })
  })

  it('caches a default independently from an override, even with the same value', () => {
    const Value = createToken<object>()
    const shared = {}
    const factory = vi.fn(({ value }: { value: object }) => ({ value }))
    const Read = createSyncTask({ using: { value: Value.default(shared) }, factory })
    const Root = createSyncTask({
      using: {
        first: Read,
        branch: withBindings(Read, [Value.bind(shared)]),
        last: Read,
      },
      factory: ({ first, branch, last }) => ({ first, branch, last }),
    })

    const { first, branch, last } = resolveSync(Root)
    expect(first).toBe(last)
    expect(first).not.toBe(branch)
    expect(first.value).toBe(branch.value)
    expect(factory).toHaveBeenCalledTimes(2)
  })
})

describe('Token bindings', () => {
  it('injects the nearest binding and reuses the ancestor result after a shadow', () => {
    const Color = createToken<string>().withTag('color')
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

  it('shares transitive results across scopes using the same binding object', () => {
    const Value = createToken<object>()
    const value = {}
    const binding = Value.bind(value)
    const factory = vi.fn(({ value }: { value: object }) => ({ value }))
    const Read = createSyncTask({ using: { value: Value }, factory })
    const Intermediate = createSyncTask({
      using: { read: Read },
      factory: ({ read }) => read,
    })
    const Root = createSyncTask({
      using: {
        original: Intermediate,
        local: withBindings(Intermediate, [binding]),
        sibling: withBindings(Intermediate, [binding]),
        distinct: withBindings(Intermediate, [Value.bind(value)]),
      },
      factory: (values) => values,
    })
    const result = resolveSync(Root, { bindings: [binding] })
    expect(result.local).toBe(result.original)
    expect(result.sibling).toBe(result.original)
    expect(result.distinct).not.toBe(result.original)
    expect(result.distinct.value).toBe(result.original.value)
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
