import { expect, it, vi } from 'vitest'
import { ContainerClosedError, GlobalServiceDependencyError } from '../src/errors.js'
import {
  createContainer,
  createService,
  createSyncTask,
  createTask,
  createToken,
  withBindings,
} from '../src/index.js'

it('shares lazy global initialization across resolutions and ignores narrower bindings', async () => {
  const Config = createToken<string>()
  const init = vi.fn(({ config }: { config: string }) => ({ config }))
  const dispose = vi.fn()
  const Global = createService({ using: { config: Config }, init, dispose })
  const container = createContainer({
    bindings: [Config.bind('global')],
    services: [Global],
  })
  const factory = vi.fn(({ service }: { service: { config: string } }) => ({ service }))
  const Read = createTask({ using: { service: Global }, factory })
  const Root = createTask({
    using: { direct: Read, branch: withBindings(Read, [Config.bind('branch')]) },
    factory: (values) => values,
  })

  const request = container.resolve(Root, { bindings: [Config.bind('request')] })
  expect(init).not.toHaveBeenCalled()
  const [first, second] = await Promise.all([
    request.get(),
    container.resolve(Root).get(),
  ])
  expect(first.direct).toBe(first.branch)
  expect(first.direct).not.toBe(second.direct)
  expect(first.direct.service).toBe(second.direct.service)
  expect(init).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ config: 'global' })
  )
  expect(factory).toHaveBeenCalledTimes(2)
  expect(dispose).not.toHaveBeenCalled()

  await container.close()
  expect(dispose).toHaveBeenCalledExactlyOnceWith(first.direct.service)

  // Registration is per container; another container can use the same unit locally.
  const other = createContainer({ bindings: [Config.bind('other')] })
  await expect(other.resolve(Global).get()).resolves.toEqual({ config: 'other' })
  expect(dispose).toHaveBeenCalledTimes(2)
})

it('waits for active resolutions including local cleanup and closes globals once', async () => {
  const started = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const events: string[] = []
  const Global = createService({
    init: () => 42,
    dispose: () => {
      events.push('global')
    },
  })
  const Local = createService({
    using: { global: Global },
    init: ({ global }) => global,
    dispose: () => {
      events.push('local')
    },
  })
  const Root = createTask({
    using: { local: Local },
    async factory({ local }) {
      started.resolve()
      await release.promise
      events.push('root')
      return local
    },
  })
  const container = createContainer({ services: [Global] })
  const mapper = vi.fn(() => 0)
  const deferred = container.resolve(Root).mapError(mapper)
  const resolution = deferred.get()
  await started.promise
  const closing = container.close()
  expect(container[Symbol.asyncDispose]()).toBe(closing)
  await expect(deferred.get()).rejects.toBeInstanceOf(ContainerClosedError)
  expect(mapper).not.toHaveBeenCalled()
  expect(events).toEqual([])

  release.resolve()
  await expect(resolution).resolves.toBe(42)
  await closing
  expect(events).toEqual(['root', 'local', 'global'])
  await expect(deferred.get()).rejects.toBeInstanceOf(ContainerClosedError)
})

it('closes global dependents before dependencies and continues after a disposal failure', async () => {
  const events: string[] = []
  const failure = new Error('dispose')
  const observer = vi.fn()
  const Base = createService({
    init: () => 1,
    dispose: () => {
      events.push('base')
    },
  })
  const Dependent = createService({
    using: { base: Base },
    init: ({ base }) => base + 1,
    dispose: () => {
      events.push('dependent')
      throw failure
    },
  }).onDisposeError(observer)
  const unused = vi.fn()
  const Unused = createService({ init: unused, dispose: unused })

  await expect(
    (async () => {
      await using container = createContainer({ services: [Base, Dependent, Unused] })
      await expect(container.resolve(Dependent).get()).resolves.toBe(2)
      expect(events).toEqual([])
    })()
  ).rejects.toBe(failure)
  expect(events).toEqual(['dependent', 'base'])
  expect(observer).toHaveBeenCalledExactlyOnceWith(failure)
  expect(unused).not.toHaveBeenCalled()
})

it('rejects a global service with a transitive local service dependency at registration', () => {
  const init = vi.fn()
  const Local = createService({ init, dispose: vi.fn() })
  const Intermediate = createSyncTask({
    using: { local: Local },
    factory: ({ local }) => local,
  })
  const Global = createService(
    {
      using: { intermediate: Intermediate },
      init: ({ intermediate }) => intermediate,
      dispose: vi.fn(),
    },
    'global'
  )

  expect(() => createContainer({ services: [Global] })).toThrow(
    GlobalServiceDependencyError
  )
  expect(init).not.toHaveBeenCalled()
})

it('shares a failed global initialization concurrently and retries on a later get', async () => {
  const pending = Promise.withResolvers<number>()
  const failure = new RangeError('init')
  const init = vi
    .fn<() => Promise<number>>()
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValue(42)
  const observer = vi.fn()
  const dispose = vi.fn()
  const Global = createService({ init, dispose }).onInitError(observer)
  const container = createContainer({ services: [Global] })
  const first = container.resolve(Global).get()
  const second = container.resolve(Global).get()
  pending.reject(failure)

  const [firstFailure, secondFailure] = await Promise.all([
    first.catch((error: unknown) => error),
    second.catch((error: unknown) => error),
  ])
  expect(firstFailure).toMatchObject({ cause: failure })
  expect(secondFailure).toBe(firstFailure)
  expect(observer).toHaveBeenCalledExactlyOnceWith(failure)
  expect(init).toHaveBeenCalledTimes(1)

  await expect(container.resolve(Global).get()).resolves.toBe(42)
  await container.close()
  expect(init).toHaveBeenCalledTimes(2)
  expect(dispose).toHaveBeenCalledExactlyOnceWith(42)
})
