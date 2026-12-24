import { describe, expectTypeOf, it } from 'vitest'
import {
  type Binding,
  type Container,
  createContainer,
  createService,
  createSyncContainer,
  createSyncTask,
  createTask,
  createToken,
  type Result,
  resolve,
  resolveSync,
  type Service,
  type Task,
  type Token,
  type Unit,
  withBindings,
} from '../src/index.js'

class AppError extends Error {
  readonly code = 503
}

describe('token inference', () => {
  it('infers or preserves the binding type from the base default', () => {
    const Count = createToken(5)
    expectTypeOf(Count).toEqualTypeOf<Token<number>>()
    expectTypeOf(Count.bind(7)).toEqualTypeOf<Binding<number>>()
    expectTypeOf(Count.bind).parameter(0).toEqualTypeOf<number>()
    expectTypeOf(createToken('ready')).toEqualTypeOf<Token<string>>()
    expectTypeOf(createToken({ count: 5 })).toEqualTypeOf<Token<{ count: number }>>()
    expectTypeOf(createToken<number | undefined>(5)).toEqualTypeOf<
      Token<number | undefined>
    >()
    expectTypeOf(createToken<undefined>()).toEqualTypeOf<Token<undefined>>()
    expectTypeOf(resolveSync(createToken(undefined))).toEqualTypeOf<undefined>()
    expectTypeOf(createToken(null)).toEqualTypeOf<Token<null>>()
  })

  it('keeps only the latest variant default and preserves it through tags', () => {
    const Count = createToken(5)
      .withTag('count')
      .default('auto' as const)
    expectTypeOf(resolveSync(Count)).toEqualTypeOf<number | 'auto'>()
    const Replaced = Count.default(false as const).withTag('replacement')
    expectTypeOf(Replaced).toEqualTypeOf<Token<number, false>>()
    expectTypeOf(resolveSync(Replaced)).toEqualTypeOf<number | false>()
    expectTypeOf(Replaced.bind).parameter(0).toEqualTypeOf<number>()
    expectTypeOf(resolveSync(Replaced.default(undefined))).toEqualTypeOf<
      number | undefined
    >()
    expectTypeOf(resolveSync(Replaced.default(null))).toEqualTypeOf<number | null>()
  })
})

describe('task inference', () => {
  it('infers named and symbol dependencies, including promises from sync units', () => {
    const key = Symbol()
    const Async = createTask(async () => 'async' as const)
    const Sync = createSyncTask(() => Promise.resolve(5))
    const Deferred = createToken<Promise<boolean>>()
    const using = { [key]: Async, sync: Sync, deferred: Deferred }

    const AsyncRoot = createTask({
      using,
      factory: ({ [key]: value, sync, deferred }) => {
        expectTypeOf(value).toEqualTypeOf<'async'>()
        expectTypeOf(sync).toEqualTypeOf<Promise<number>>()
        expectTypeOf(deferred).toEqualTypeOf<Promise<boolean>>()
        return Promise.resolve({ value })
      },
    })
    const SyncRoot = createSyncTask({
      using,
      factory: ({ [key]: value, sync, deferred }) => {
        expectTypeOf(value).toEqualTypeOf<Promise<'async'>>()
        expectTypeOf(sync).toEqualTypeOf<Promise<number>>()
        expectTypeOf(deferred).toEqualTypeOf<Promise<boolean>>()
        return value
      },
    })
    expectTypeOf(AsyncRoot).toEqualTypeOf<Task<{ value: 'async' }, false>>()
    expectTypeOf(SyncRoot).toEqualTypeOf<Task<Promise<'async'>, true>>()
  })

  it('widens a mapped task without changing its source or sync mode', () => {
    const Async = createTask(() => 5)
    const Mapped = Async.mapError(AppError, (error) => {
      expectTypeOf(error).toEqualTypeOf<AppError>()
      return Promise.resolve('fallback' as const)
    }).mapError((error) => {
      expectTypeOf(error).toEqualTypeOf<unknown>()
      return null
    })
    expectTypeOf(Async).toEqualTypeOf<Task<number, false>>()
    expectTypeOf(Mapped).toEqualTypeOf<Task<number | 'fallback' | null, false>>()

    const Sync = createSyncTask(() => 5).mapError(AppError, () =>
      Promise.resolve('fallback')
    )
    expectTypeOf(Sync).toEqualTypeOf<Task<number | Promise<string>, true>>()
    expectTypeOf(resolveSync(Sync)).toEqualTypeOf<number | Promise<string>>()
    expectTypeOf(resolve(Sync)).toEqualTypeOf<Promise<number | string>>()
  })

  it('preserves undefined through dependencies and scoped resolution', () => {
    const Value = createToken<number | undefined>(5)
    const Read = createTask({
      using: { value: Value },
      factory: ({ value }) => {
        expectTypeOf(value).toEqualTypeOf<number | undefined>()
        return value
      },
    })
    const scoped = withBindings(Read, [Value.bind(undefined)])
    expectTypeOf(resolve(scoped)).toEqualTypeOf<Promise<number | undefined>>()

    const Recovered = createSyncTask(() => 'result').mapError(() => undefined)
    expectTypeOf(resolveSync(Recovered)).toEqualTypeOf<string | undefined>()
  })
})

describe('container and scope inference', () => {
  it('preserves the unit result and its sync mode through scoped bindings', () => {
    const Count = createToken(5)
    const binding = Count.bind(7)
    const Sync = withBindings(Count.default('auto' as const), [binding])
    const Async = withBindings(
      createTask(() => true),
      [binding]
    )
    expectTypeOf(Sync).toEqualTypeOf<Unit<number | 'auto', true>>()
    expectTypeOf(Async).toEqualTypeOf<Unit<boolean, false>>()
    expectTypeOf(resolveSync(Sync, { bindings: [binding] })).toEqualTypeOf<
      number | 'auto'
    >()
    expectTypeOf(resolveSync(Async)).toEqualTypeOf<Promise<boolean>>()
    expectTypeOf(resolve(Sync)).toEqualTypeOf<Promise<number | 'auto'>>()
  })

  it('tracks result mapping locally across sync and async entry points', () => {
    const Sync = createSyncTask(() => 5)
    const Async = createTask(() => true)
    const container = createContainer()
    const syncContainer = createSyncContainer()
    expectTypeOf(container).toEqualTypeOf<Container>()
    expectTypeOf(syncContainer).toEqualTypeOf<Container<true>>()

    const original = container.resolve(Sync)
    const mapped = original
      .mapError(AppError, (error) => {
        expectTypeOf(error).toEqualTypeOf<AppError>()
        return Promise.resolve('fallback' as const)
      })
      .mapError((error) => {
        expectTypeOf(error).toEqualTypeOf<unknown>()
        return null
      })
    expectTypeOf(original).toEqualTypeOf<Result<number, false, true>>()
    expectTypeOf(original.get()).toEqualTypeOf<Promise<number>>()
    expectTypeOf(mapped.get()).toEqualTypeOf<Promise<number | 'fallback' | null>>()
    expectTypeOf(container.resolve(Async).get()).toEqualTypeOf<Promise<boolean>>()

    const fallback = () => Promise.resolve('fallback')
    expectTypeOf(syncContainer.resolve(Sync).mapError(fallback).get()).toEqualTypeOf<
      number | Promise<string>
    >()
    expectTypeOf(syncContainer.resolve(Async).mapError(fallback).get()).toEqualTypeOf<
      Promise<boolean | string>
    >()
  })
})

describe('service inference', () => {
  it('infers the initialized instance, its disposer, and async injection', () => {
    const Port = createToken(80)
    const Config = createTask(() => 'localhost')
    const Server = createService({
      using: { port: Port, host: Config },
      init({ port, host }) {
        expectTypeOf(port).toEqualTypeOf<number>()
        expectTypeOf(host).toEqualTypeOf<string>()
        return Promise.resolve({ port, host })
      },
      dispose(instance) {
        expectTypeOf(instance).toEqualTypeOf<{ port: number; host: string }>()
      },
    })
    const Observed = Server.onInitError(AppError, (error) => {
      expectTypeOf(error).toEqualTypeOf<AppError>()
      return 'ignored'
    }).onDisposeError((error) => {
      expectTypeOf(error).toEqualTypeOf<unknown>()
      return Promise.resolve(null)
    })
    expectTypeOf(Observed).toEqualTypeOf<Service<{ port: number; host: string }>>()

    const Async = createTask({
      using: { server: Observed },
      factory: ({ server }) => server,
    })
    const Sync = createSyncTask({
      using: { server: Observed },
      factory: ({ server }) => server,
    })
    expectTypeOf(Async).toEqualTypeOf<Task<{ port: number; host: string }, false>>()
    expectTypeOf(Sync).toEqualTypeOf<
      Task<Promise<{ port: number; host: string }>, true>
    >()

    const container = createContainer({ services: [Observed] })
    expectTypeOf(container.resolve(Async).get()).toEqualTypeOf<
      Promise<{ port: number; host: string }>
    >()
    expectTypeOf(container.close()).toEqualTypeOf<Promise<void>>()
    expectTypeOf(container[Symbol.asyncDispose]()).toEqualTypeOf<PromiseLike<void>>()
  })

  it('can infer and inject a service whose instance is undefined', () => {
    const Empty = createService({
      init: () => undefined,
      dispose(value) {
        expectTypeOf(value).toEqualTypeOf<undefined>()
      },
    })
    const Consumer = createTask({
      using: { service: Empty },
      factory: ({ service }) => service,
    })
    expectTypeOf(resolve(Consumer)).toEqualTypeOf<Promise<undefined>>()
  })
})
