import { describe, expect, it } from 'vitest'
import {
  CycleError,
  DuplicateDependencyError,
  ExecutionError,
  MissingBindingError,
} from '../src/errors.js'
import {
  as,
  createSyncTask,
  createTask,
  createToken,
  resolve,
  resolveSync,
} from '../src/index.js'

describe('Error handling', () => {
  it('should propagate errors from factory functions', () => {
    const FailingTask = createSyncTask(() => {
      throw new Error('Factory error')
    })

    const DependentTask = createTask({
      using: [as(FailingTask, 'failing')],
      factory: (deps) => deps.failing + 1,
    })

    return expect(resolve(DependentTask)).rejects.toThrow(ExecutionError)
  })

  it('should detect duplicate dependency names and throw an error', () => {
    const Task1 = createSyncTask(() => 10)

    const Task2 = createSyncTask(() => 20)

    const MainTask = createSyncTask({
      using: [as(Task1, 'sharedDep'), as(Task2, 'sharedDep')],
      factory: (deps) => deps.sharedDep + 5,
    })

    expect(() => resolveSync(MainTask)).toThrow(DuplicateDependencyError)
  })
})

describe('Circular dependencies', () => {
  it('should detect circular dependencies and throw an error', async () => {
    const TaskA = createTask(() => 52)

    const TaskB = createTask({
      using: [as(TaskA, 'taskA')],
      factory: (deps) => deps.taskA + 1,
    })

    // Introducing circular dependency
    TaskA.using.push(TaskB as never)

    await expect(resolve(TaskA)).rejects.toThrow(CycleError)
  })

  it('should detect indirect circular dependencies and throw an error', async () => {
    const TaskX = createTask(() => 'X')

    const TaskY = createTask({
      using: [TaskX.as('taskX')],
      factory: (deps) => `${deps.taskX}Y`,
    })

    const TaskZ = createTask({
      using: [TaskY.as('taskY')],
      factory: (deps) => `${deps.taskY}Z`,
    })

    // Introducing indirect circular dependency
    TaskX.using.push(TaskZ as never)

    await expect(resolve(TaskX)).rejects.toThrow(CycleError)
  })

  it('should handle self-referencing tasks and throw an error', async () => {
    const SelfRefTask = createTask(() => 'Self')

    // Introducing self-reference
    SelfRefTask.using.push(SelfRefTask as never)

    await expect(resolve(SelfRefTask)).rejects.toThrow(CycleError)
  })
})

describe('Token binding errors', () => {
  it('should throw an error when a required token is not bound', async () => {
    const Token = createToken<number>()

    const MainTask = createTask({
      using: [as(Token, 'requiredToken')],
      factory: (deps) => deps.requiredToken * 2,
    })

    await expect(resolve(MainTask)).rejects.toThrow(MissingBindingError)
  })

  it('should throw an error when a token is bound dynamically but required statically', async () => {
    const DynamicToken = createToken<string>()

    const DynamicBindingTask = createTask({
      using: [as(DynamicToken.bind('dynamicValue'), 'dynamicToken')],
      factory: (deps) => deps.dynamicToken,
    })

    const MainTask = createTask({
      using: [DynamicBindingTask, as(DynamicToken, 'dynamicToken')],
      factory: (deps) => deps.dynamicToken.toUpperCase(),
    })

    await expect(resolve(MainTask)).rejects.toThrow(MissingBindingError)
  })

  it('should throw an error when a binding is not in the correct scope', async () => {
    const FlagToken = as(createToken<boolean>(), 'flagToken')

    const DependentTask = as(
      createTask({
        using: [FlagToken],
        factory: (deps) => (deps.flagToken ? 'ON' : 'OFF'),
      }),
      'dependentTask'
    )

    const MainTask = createTask({
      using: [DependentTask, FlagToken.bind(true)],
      factory: (deps) => deps.dependentTask,
    })

    await expect(resolve(MainTask)).rejects.toThrow(MissingBindingError)
  })
})
