import { expect, expectTypeOf, it, vi } from 'vitest'
import { SyncServiceResolutionError } from '../src/errors.js'
import {
  createContainer,
  createService,
  createSyncTask,
  createTask,
  createToken,
  resolve,
  resolveSync,
  withBindings,
} from '../src/index.js'

it('initializes local services lazily, shares them by binding, and closes them after the root', async () => {
  const Name = createToken<string>()
  const init = vi.fn(async ({ name }: { name: string }) => ({ name, open: true }))
  const dispose = vi.fn((service: { open: boolean }) => {
    service.open = false
  })
  const Local = createService({ using: { name: Name }, init, dispose })
  const binding = Name.bind('parent')
  const Check = createSyncTask({
    using: { local: Local },
    factory: ({ local }) => {
      expectTypeOf(local).toEqualTypeOf<Promise<{ name: string; open: boolean }>>()
      return local
    },
  })
  const Root = createTask({
    using: {
      local: Local,
      check: Check,
      shared: withBindings(Local, [binding]),
      branch: withBindings(Local, [Name.bind('branch')]),
    },
    async factory({ local, check, shared, branch }) {
      expectTypeOf(local).toEqualTypeOf<{ name: string; open: boolean }>()
      expect(await check).toBe(local)
      expect(shared).toBe(local)
      expect(local.open).toBe(true)
      expect(branch.open).toBe(true)
      return [local, branch]
    },
  })
  const result = createContainer().resolve(Root, { bindings: [binding] })
  expect(init).not.toHaveBeenCalled()

  await expect(result.get()).resolves.toEqual([
    { name: 'parent', open: false },
    { name: 'branch', open: false },
  ])
  expect(init).toHaveBeenCalledTimes(2)
  expect(dispose).toHaveBeenCalledTimes(2)
  await result.get()
  expect(init).toHaveBeenCalledTimes(4)
  expect(dispose).toHaveBeenCalledTimes(4)
})

it.each([
  'task',
  'result',
  'unhandled',
])('closes acquired local services when initialization fails (%s)', async (recovery) => {
  const failure = new RangeError('cannot open')
  const events: string[] = []
  const Base = createService({
    init: () => 'base',
    dispose: () => {
      events.push('base')
    },
  })
  const Dependent = createService({
    using: { base: Base },
    init: ({ base }) => `${base}/dependent`,
    dispose: () => {
      events.push('dependent')
    },
  })
  const disposeFailed = vi.fn()
  const observer = vi.fn(async (error: RangeError) => {
    expect(error).toBe(failure)
    await Promise.resolve()
    events.push('observed')
    return 'not a service instance'
  })
  const Broken = createService({
    using: { dependent: Dependent },
    init: () => {
      throw failure
    },
    dispose: disposeFailed,
  }).onInitError(RangeError, observer)
  const factory = vi.fn()
  const Task = createTask({ using: { broken: Broken }, factory })
  const taskHandler = vi.fn(() => 'task fallback')
  const resultHandler = vi.fn(() => 'result fallback')
  const result = createContainer().resolve(
    recovery === 'task' ? Task.mapError(RangeError, taskHandler) : Task
  )

  if (recovery === 'unhandled') {
    await expect(result.get()).rejects.toMatchObject({ cause: failure })
  } else {
    const configured =
      recovery === 'result' ? result.mapError(RangeError, resultHandler) : result
    await expect(configured.get()).resolves.toBe(`${recovery} fallback`)
  }
  expect(events).toEqual(['observed', 'dependent', 'base'])
  expect(observer).toHaveBeenCalledExactlyOnceWith(failure)
  expect(taskHandler).toHaveBeenCalledTimes(recovery === 'task' ? 1 : 0)
  expect(resultHandler).toHaveBeenCalledTimes(recovery === 'result' ? 1 : 0)
  expect(factory).not.toHaveBeenCalled()
  expect(disposeFailed).not.toHaveBeenCalled()
})

it('waits for work started behind a sync task before disposing its service', async () => {
  const { promise, resolve: release } = Promise.withResolvers<void>()
  const dispose = vi.fn()
  const Local = createService({ init: () => 'local', dispose })
  const Work = createTask({
    using: { local: Local },
    async factory({ local }) {
      await promise
      expect(dispose).not.toHaveBeenCalled()
      return local
    },
  })
  const Root = createSyncTask({
    using: { work: Work },
    factory: () => 'root',
  })
  const result = resolve(Root)
  release()
  await expect(result).resolves.toBe('root')
  expect(dispose).toHaveBeenCalledExactlyOnceWith('local')
})

it('closes a service that finishes initializing after the root has failed', async () => {
  const pending = Promise.withResolvers<string>()
  const dispose = vi.fn()
  const Local = createService({ init: () => pending.promise, dispose })
  const failure = new Error('root failed')
  const Root = createSyncTask({
    using: { local: Local },
    factory: () => {
      throw failure
    },
  })

  const result = resolve(Root)
  const rejection = expect(result).rejects.toMatchObject({ cause: failure })
  pending.resolve('late service')
  await rejection
  expect(dispose).toHaveBeenCalledExactlyOnceWith('late service')
})

it('preserves task and cleanup failures and observes every failed disposal', async () => {
  const taskFailure = new Error('task')
  const firstFailure = new RangeError('first dispose')
  const secondFailure = new Error('second dispose')
  const observerFailure = new Error('observer failed')
  const firstObserver = vi.fn(() => {
    throw observerFailure
  })
  const secondObserver = vi.fn(() => 'ignored')
  const First = createService({
    init: () => undefined,
    dispose: () => {
      throw firstFailure
    },
  }).onDisposeError(RangeError, firstObserver)
  const Second = createService({
    using: { first: First },
    init: () => undefined,
    dispose: () => Promise.reject(secondFailure),
  }).onDisposeError(secondObserver)
  const Task = createTask({
    using: { second: Second },
    factory: () => {
      throw taskFailure
    },
  })

  await expect(resolve(Task)).rejects.toMatchObject({
    name: 'SuppressedError',
    suppressed: { cause: taskFailure },
    error: {
      errors: [secondFailure, { error: observerFailure, suppressed: firstFailure }],
    },
  })
  expect(firstObserver).toHaveBeenCalledExactlyOnceWith(firstFailure)
  expect(secondObserver).toHaveBeenCalledExactlyOnceWith(secondFailure)
})

it('allows typed recovery from an init failure even if its observer fails', async () => {
  const failure = new RangeError('init')
  const observerFailure = new Error('observer')
  const Local = createService({
    init: () => Promise.reject(failure),
    dispose: vi.fn(),
  }).onInitError(() => Promise.reject(observerFailure))
  const Root = createTask({
    using: { local: Local },
    factory: ({ local }) => local,
  })
  const recovery = vi.fn(() => 'fallback')

  await expect(resolve(Root)).rejects.toMatchObject({
    name: 'SuppressedError',
    error: observerFailure,
    suppressed: { cause: failure },
  })
  await expect(resolve(Root.mapError(RangeError, recovery))).resolves.toBe('fallback')
  expect(recovery).toHaveBeenCalledExactlyOnceWith(failure)
})

it('keeps disposal failures outside Result.mapError', async () => {
  const cleanup = new Error('dispose')
  const Local = createService({ init: () => 1, dispose: () => Promise.reject(cleanup) })
  const mapper = vi.fn()
  await expect(createContainer().resolve(Local).mapError(mapper).get()).rejects.toBe(
    cleanup
  )
  expect(mapper).not.toHaveBeenCalled()
})

it('rejects a sync entry point before running a graph with services', () => {
  const init = vi.fn()
  const Local = createService({ init, dispose: vi.fn() })
  const Task = createSyncTask({ using: { local: Local }, factory: vi.fn() })
  expect(() => resolveSync(Task)).toThrow(SyncServiceResolutionError)
  expect(init).not.toHaveBeenCalled()
})
