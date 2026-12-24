import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { ExecutionError, MissingBindingError } from '../src/errors.js'
import {
  createContainer,
  createSyncContainer,
  createSyncTask,
  createTask,
  createToken,
  resolve,
  resolveSync,
  withBindings,
} from '../src/index.js'

class BaseError extends Error {}
class SpecificError extends BaseError {
  constructor(readonly code: number) {
    super(`Code ${code}`)
  }
}
class DerivedError extends SpecificError {}

describe('Task error handlers', () => {
  it('runs only the closest matching handler, independent of registration order', () => {
    const error = new DerivedError(42)
    const base = vi.fn(() => 'base')
    const fallback = vi.fn(() => 'fallback')
    const specific = vi.fn((received: SpecificError) => received.code)
    const Task = createSyncTask(() => {
      throw error
    })
      .mapError(fallback)
      .mapError(SpecificError, specific)
      .mapError(BaseError, base)

    expect(resolveSync(Task)).toBe(42)
    expect(specific).toHaveBeenCalledExactlyOnceWith(error)
    expect(base).not.toHaveBeenCalled()
    expect(fallback).not.toHaveBeenCalled()

    const exact = vi.fn(() => 'exact')
    expect(resolveSync(Task.mapError(DerivedError, exact))).toBe('exact')
    expect(exact).toHaveBeenCalledExactlyOnceWith(error)
  })

  it('uses the untyped fallback for unmatched classes and non-Error throws', () => {
    const typed = vi.fn()
    const error = new RangeError('unmatched')
    const handler = vi.fn((failure: unknown) => failure === error)
    const Task = createSyncTask(() => {
      throw error
    })
      .mapError(SpecificError, typed)
      .mapError(handler)

    expect(resolveSync(Task)).toBe(true)
    expect(typed).not.toHaveBeenCalled()
    expect(handler).toHaveBeenCalledExactlyOnceWith(error)

    const onlyFallback = vi.fn(() => undefined)
    const NonError = createSyncTask(() => {
      throw undefined
    }).mapError(onlyFallback)
    expect(resolveSync(NonError)).toBeUndefined()
    expect(onlyFallback).toHaveBeenCalledExactlyOnceWith(undefined)
  })

  it('adds handler result types without modifying the original task', async () => {
    const Original = createTask((): number => {
      throw new DerivedError(42)
    }, 'original')
    const Recovered = Original.mapError(SpecificError, (error) => {
      expectTypeOf(error).toEqualTypeOf<SpecificError>()
      return Promise.resolve(error.code.toString())
    }).mapError((error) => {
      expectTypeOf(error).toEqualTypeOf<unknown>()
      return false
    })

    const recovered = resolve(Recovered)
    expectTypeOf(recovered).toEqualTypeOf<Promise<number | string | boolean>>()
    await expect(recovered).resolves.toBe('42')
    await expect(resolve(Original)).rejects.toBeInstanceOf(ExecutionError)
  })

  it('memoizes successful async recovery and injects its promise into sync consumers', async () => {
    const error = new DerivedError(42)
    const factory = vi.fn(() => Promise.reject(error))
    const fallback = vi.fn(() => Promise.resolve('recovered'))
    const Original = createTask(factory)
    const Recovered = Original.mapError(SpecificError, fallback)
    const Alternate = Original.mapError(SpecificError, () => null)
    const observed = vi.fn()
    const Consumer = createSyncTask({
      using: { first: Recovered, second: Recovered, original: Original },
      factory: ({ first, second, original }) => {
        expectTypeOf(first).toEqualTypeOf<Promise<string>>()
        expect(first).toBe(second)
        return original.catch(observed)
      },
    })
    const Root = createTask({
      using: { consumer: Consumer, recovered: Recovered, alternate: Alternate },
      factory: async ({ consumer, recovered, alternate }) => {
        await consumer
        return [recovered, alternate]
      },
    })

    await expect(resolve(Root)).resolves.toEqual(['recovered', null])
    expect(factory).toHaveBeenCalledTimes(1)
    expect(fallback).toHaveBeenCalledExactlyOnceWith(error)
    expect(observed).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ cause: error })
    )
  })

  it('shares a successful factory execution across the original and mapped variants', () => {
    const factory = vi.fn(() => ({}))
    const mapper = vi.fn(() => null)
    const Original = createSyncTask(factory)
    const Mapped = Original.mapError(mapper)
    const Root = createSyncTask({
      using: { original: Original, mapped: Mapped },
      factory: ({ original, mapped }) => ({ original, mapped }),
    })

    const { original, mapped } = resolveSync(Root)
    expect(mapped).toBe(original)
    expect(factory).toHaveBeenCalledTimes(1)
    expect(mapper).not.toHaveBeenCalled()
  })

  it('allows the consumer to recover an unhandled dependency failure', async () => {
    const error = new DerivedError(42)
    const Dependency = createTask(() => Promise.reject(error)).mapError(
      TypeError,
      () => 1
    )
    const factory = vi.fn(({ value }: { value: number }) => value)
    const Root = createTask({ using: { value: Dependency }, factory }).mapError(
      SpecificError,
      (failure) => failure.code
    )

    await expect(resolve(Root)).resolves.toBe(42)
    expect(factory).not.toHaveBeenCalled()
  })

  it('caches missing-token recovery separately from a supplied binding', () => {
    const Token = createToken<number>().withTag('number')
    const handler = vi.fn(() => 'missing')
    const Dependency = createSyncTask({
      using: { value: Token },
      factory: ({ value }) => value,
    }).mapError(MissingBindingError, handler)
    const Root = createSyncTask({
      using: {
        first: Dependency,
        bound: withBindings(Dependency, [Token.bind(5)]),
        last: Dependency,
      },
      factory: ({ first, bound, last }) => [first, bound, last],
    })

    expect(resolveSync(Root)).toEqual(['missing', 5, 'missing'])
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it.each([
    'sync',
    'async',
  ])('shares %s task failures across scopes only for the same binding', async (mode) => {
    const Value = createToken<number>()
    const binding = Value.bind(42)
    const factory = vi.fn(({ value }: { value: number }) => {
      throw new SpecificError(value)
    })
    const options = { using: { value: Value }, factory }
    const handler = vi.fn((error: SpecificError) => error)
    const Recovered =
      mode === 'sync'
        ? createSyncTask(options).mapError(SpecificError, handler)
        : createTask(options).mapError(SpecificError, handler)
    const Root = createTask({
      using: {
        parent: Recovered,
        child: withBindings(Recovered, [binding]),
        distinct: withBindings(Recovered, [Value.bind(42)]),
        parentAgain: Recovered,
      },
      factory: (values) => values,
    })

    const { parent, child, distinct, parentAgain } = await resolve(Root, {
      bindings: [binding],
    })
    expect(parent.code).toBe(42)
    expect(child).toBe(parent)
    expect(distinct.code).toBe(42)
    expect(distinct).not.toBe(parent)
    expect(parentAgain).toBe(parent)
    expect(factory).toHaveBeenCalledTimes(2)
    expect(handler).toHaveBeenCalledTimes(2)
  })

  it('propagates errors thrown by handlers without trying other handlers on that task', () => {
    const handlerError = new Error('handler failed')
    const fallback = vi.fn()
    const Task = createSyncTask(() => {
      throw new DerivedError(42)
    })
      .mapError(SpecificError, () => {
        throw handlerError
      })
      .mapError(fallback)

    expect(() => resolveSync(Task)).toThrow(handlerError)
    expect(fallback).not.toHaveBeenCalled()
  })

  it('caches sync mapper failures without replacing the original failure', () => {
    const sourceError = new SpecificError(42)
    const mappedError = new RangeError('mapper failed')
    const factory = vi.fn(() => {
      throw sourceError
    })
    const mapper = vi.fn(() => {
      throw mappedError
    })
    const Original = createSyncTask(factory)
    const Mapped = Original.mapError(SpecificError, mapper)
    const FirstConsumer = createSyncTask({
      using: { value: Mapped },
      factory: ({ value }) => value,
    }).mapError(RangeError, (error) => error)
    const SecondConsumer = createSyncTask({
      using: { value: Mapped },
      factory: ({ value }) => value,
    }).mapError(RangeError, (error) => error)
    const Root = createSyncTask({
      using: {
        first: FirstConsumer,
        second: SecondConsumer,
        original: Original.mapError(SpecificError, (error) => error),
      },
      factory: ({ first, second, original }) => ({ first, second, original }),
    })

    const result = resolveSync(Root)
    expect(result.first).toBe(mappedError)
    expect(result.second).toBe(mappedError)
    expect(result.original).toBe(sourceError)
    expect(factory).toHaveBeenCalledTimes(1)
    expect(mapper).toHaveBeenCalledExactlyOnceWith(sourceError)
  })
})

describe('Result error handlers', () => {
  it('recovers an unhandled failure at the root, using the closest match', async () => {
    const error = new DerivedError(42)
    const specific = vi.fn((failure: SpecificError) => failure.code)
    const base = vi.fn(() => 'base')
    const fallback = vi.fn(() => false)
    const Dependency = createTask((): Promise<number> => Promise.reject(error))
    const rootFactory = vi.fn(({ value }: { value: number }) => ({ value }))
    const Root = createTask({ using: { value: Dependency }, factory: rootFactory })
    const container = createContainer()
    const original = container.resolve(Root)
    const configured = original
      .mapError(SpecificError, specific)
      .mapError(BaseError, base)
      .mapError(fallback)

    const result = configured.get()
    expectTypeOf(result).toEqualTypeOf<
      Promise<{ value: number } | number | string | boolean>
    >()
    await expect(result).resolves.toBe(42)
    expect(specific).toHaveBeenCalledExactlyOnceWith(error)
    expect(base).not.toHaveBeenCalled()
    expect(fallback).not.toHaveBeenCalled()
    expect(rootFactory).not.toHaveBeenCalled()
    await expect(original.get()).rejects.toMatchObject({ cause: error })
    const unrelated = container.resolve(createTask(() => 1)).get()
    expectTypeOf(unrelated).toEqualTypeOf<Promise<number>>()
    await expect(unrelated).resolves.toBe(1)
  })

  it('leaves recovery to a task if it has a matching handler', async () => {
    const rootFallback = vi.fn(() => 'container fallback')
    const localFallback = vi.fn(() => 'task fallback')
    const Dependency = createSyncTask(() => {
      throw new DerivedError(42)
    }).mapError(BaseError, localFallback)
    const Root = createTask({
      using: { value: Dependency },
      factory: ({ value }) => `received ${value}`,
    })

    const result = createContainer().resolve(Root).mapError(DerivedError, rootFallback)
    await expect(result.get()).resolves.toBe('received task fallback')
    expect(localFallback).toHaveBeenCalledTimes(1)
    expect(rootFallback).not.toHaveBeenCalled()
  })

  it('uses the fallback for unmatched failures and preserves pre-existing bindings', async () => {
    const Token = createToken<number>()
    const typed = vi.fn(() => 'type error')
    const fallback = vi.fn(() => 42)
    const container = createContainer({ bindings: [Token.bind(5)] })
    const error = new SpecificError(7)
    const Root = createSyncTask({
      using: { value: Token },
      factory: ({ value }) => {
        expect(value).toBe(5)
        throw error
      },
    })

    const result = container.resolve(Root).mapError(TypeError, typed).mapError(fallback)
    await expect(result.get()).resolves.toBe(42)
    expect(typed).not.toHaveBeenCalled()
    expect(fallback).toHaveBeenCalledExactlyOnceWith(error)
  })

  it('keeps sync results direct and handles async rejections through a sync container', async () => {
    const Token = createToken<number>()
    const Sync = createSyncTask({
      using: { value: Token },
      factory: ({ value }) => value,
    })
    const Async = createTask({ using: { value: Token }, factory: ({ value }) => value })
    const container = createSyncContainer()
    const recoverMissing = () => 'missing'

    const sync = container
      .resolve(Sync)
      .mapError(MissingBindingError, recoverMissing)
      .get()
    const async = container
      .resolve(Async)
      .mapError(MissingBindingError, recoverMissing)
      .get()
    expectTypeOf(sync).toEqualTypeOf<number | string>()
    expectTypeOf(async).toEqualTypeOf<Promise<number | string>>()
    expect(sync).toBe('missing')
    await expect(async).resolves.toBe('missing')
  })

  it('preserves promise-valued sync recoveries and awaits async ones', async () => {
    const promise = Promise.resolve('recovered')
    const Sync = createSyncTask((): number => {
      throw new Error('sync')
    })
    const Async = createTask((): number => {
      throw new Error('async')
    })
    const container = createSyncContainer()
    const recover = () => promise

    const sync = container.resolve(Sync).mapError(recover).get()
    const async = container.resolve(Async).mapError(recover).get()
    expectTypeOf(sync).toEqualTypeOf<number | Promise<string>>()
    expectTypeOf(async).toEqualTypeOf<Promise<number | string>>()
    expect(sync).toBe(promise)
    await expect(async).resolves.toBe('recovered')
    await expect(createContainer().resolve(Sync).mapError(recover).get()).resolves.toBe(
      'recovered'
    )
  })
})
