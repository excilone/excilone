import { expect, it, vi } from 'vitest'
import {
  CycleError,
  DuplicateBindingError,
  ExecutionError,
  MissingBindingError,
} from '../src/errors.js'
import {
  createSyncTask,
  createTask,
  createToken,
  resolve,
  resolveSync,
} from '../src/index.js'
import { definition } from '../src/units/definition.js'
import type { Unit, UnitKey } from '../src/units/unit.js'

it('wraps factory throws and rejections with the failing task and original cause', async () => {
  const error = new Error('failed')
  const sync = createSyncTask(() => {
    throw error
  }, 'sync')
  const asyncTask = createTask(() => Promise.reject(error), 'async')

  await expect(resolve(sync)).rejects.toBeInstanceOf(ExecutionError)
  await expect(resolve(asyncTask)).rejects.toMatchObject({
    cause: error,
    message: /async/,
  })
})

it('removes failed async runs so later consumers in the same resolution can retry', async () => {
  const factory = vi
    .fn<() => Promise<number>>()
    .mockRejectedValueOnce(new Error('first attempt'))
    .mockResolvedValueOnce(7)
  const Task = createTask(factory)
  const Catch = createSyncTask({
    using: { pending: Task },
    factory: ({ pending }) => pending.catch(() => 0),
  })
  const Wait = createTask({ using: { caught: Catch }, factory: ({ caught }) => caught })
  const Root = createTask({
    using: { wait: Wait, retry: Task },
    factory: ({ wait, retry }) => [wait, retry],
  })
  await expect(resolve(Root)).resolves.toEqual([0, 7])
  expect(factory).toHaveBeenCalledTimes(2)
})

it('reports a missing token and rejects duplicate bindings in a scope', async () => {
  const Token = createToken<number>('number')
  const Task = createTask({ using: { value: Token }, factory: ({ value }) => value })
  await expect(resolve(Task)).rejects.toBeInstanceOf(MissingBindingError)
  await expect(
    resolve(Task, { bindings: [Token.bind(1), Token.bind(1)] })
  ).rejects.toBeInstanceOf(DuplicateBindingError)
})

it('detects cycles in the internal graph before running factories', () => {
  const dependencies: Array<readonly [UnitKey, Unit]> = []
  const factory = vi.fn()
  const malformedTask: Unit<unknown, true> = {
    [definition]: { kind: 'task', label: 'cycle', sync: true, dependencies, factory },
  }
  const Child = createSyncTask({ using: { malformedTask }, factory }, 'child')
  dependencies.push(['child', Child])

  expect(() => resolveSync(malformedTask)).toThrow(CycleError)
  expect(() => resolveSync(malformedTask)).toThrow(/cycle -> child -> cycle/)
  expect(factory).not.toHaveBeenCalled()
})
