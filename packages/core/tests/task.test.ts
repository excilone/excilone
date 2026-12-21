import { describe, expect, it } from 'vitest'
import { as, createSyncTask, createTask, resolve, resolveSync } from '../src/index.js'

describe('Basic tasks', () => {
  it('should resolve single task', () => {
    const GreetingTask = createSyncTask(() => 'World')

    expect(resolveSync(GreetingTask)).toBe('World')
  })

  it('should resolve task with dependency', () => {
    const NameTask = createSyncTask(() => 'Alice')

    const GreetingTask = createSyncTask({
      using: [as(NameTask, 'name')],
      factory: (deps) => `Hello, ${deps.name}!`,
    })

    expect(resolveSync(GreetingTask)).toBe('Hello, Alice!')
  })

  it('should resolve task with symbol key', () => {
    const NameTask = createSyncTask(() => 'Bob')
    const AgeTask = createSyncTask(() => 30)

    const name = Symbol('name')
    const age = Symbol('age')

    const HumanTask = createSyncTask({
      using: [as(NameTask, name), as(AgeTask, age)],
      factory: (deps) => {
        const n = deps[name]
        const a = deps[age]

        return `Your name is ${n} and your age is ${a}`
      },
    })

    expect(resolveSync(HumanTask)).toBe('Your name is Bob and your age is 30')
  })

  it('should resolve nested dependencies', () => {
    const FirstNameTask = createSyncTask(() => 'John')

    const LastNameTask = createSyncTask(() => 'Doe')

    const FullNameTask = createSyncTask({
      using: [as(FirstNameTask, 'firstName'), as(LastNameTask, 'lastName')],
      factory: (deps) => `${deps.firstName} ${deps.lastName}`,
    })

    const GreetingTask = createSyncTask({
      using: [as(FullNameTask, 'fullName')],
      factory: (deps) => `Hello, ${deps.fullName}!`,
    })

    expect(resolveSync(GreetingTask)).toBe('Hello, John Doe!')
  })

  it('should execute factory functions only once per task', () => {
    let callCount = 0

    const CounterTask = as(
      createSyncTask(() => {
        callCount++
        return 42
      }),
      'counter'
    )

    const FirstDependentTask = createSyncTask({
      using: [CounterTask],
      factory: (deps) => deps.counter + 1,
    })

    const SecondDependentTask = createSyncTask({
      using: [CounterTask],
      factory: (deps) => deps.counter + 2,
    })

    const MainTask = createSyncTask({
      using: [
        as(FirstDependentTask, 'firstDependent'),
        as(SecondDependentTask, 'secondDependent'),
      ],
      factory: (deps) => deps.firstDependent + deps.secondDependent,
    })

    expect(resolveSync(MainTask)).toBe(87)
    expect(callCount).toBe(1)
  })
})

describe('Task naming', () => {
  it('should allow renaming tasks using as()', () => {
    const OriginalTask = createSyncTask(() => 100)

    const RenamedTask = as(OriginalTask, 'renamed')

    const DependentTask = createSyncTask({
      using: [RenamedTask],
      factory: (deps) => deps.renamed + 50,
    })

    expect(resolveSync(DependentTask)).toBe(150)
  })
})

describe('Asynchronous factories', () => {
  it('should handle asynchronous factory functions', () => {
    const AsyncTask = createTask(() => Promise.resolve(7))

    const DependentTask = createTask({
      using: [as(AsyncTask, 'asyncValue')],
      factory: (deps) => deps.asyncValue * 3,
    })

    return expect(resolve(DependentTask)).resolves.toBe(21)
  })

  it('should keep sync tasks that returns a promise as a promise in async container', () => {
    const SyncTask = createSyncTask({
      using: [],
      factory: () => Promise.resolve(10),
    })

    const AsyncTask = createTask({
      using: [as(SyncTask, 'taskA')],
      factory: (deps) => deps.taskA.then((value) => value * 2),
    })

    return expect(resolve(AsyncTask)).resolves.toBe(20)
  })

  it('should allow using async tasks in sync tasks but keep them as promises', () => {
    const AsyncTask = createTask(() => 5)

    const SyncTask = createSyncTask({
      using: [as(AsyncTask, 'asyncValue')],
      factory: (deps) => deps.asyncValue.then((value) => value * 4),
    })

    const result = resolveSync(SyncTask)

    expect(result).toBeInstanceOf(Promise)
    return expect(result).resolves.toBe(20)
  })
})
