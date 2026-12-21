import { describe, expect, it } from 'vitest'
import {
  as,
  createSyncTask,
  createTask,
  createToken,
  resolve,
  resolveSync,
} from '../src/index.js'

describe('Token and Binding creation', () => {
  it('should create a token and binding correctly', () => {
    const NameToken = createToken<string>()

    const GreetingTask = createSyncTask({
      using: [as(NameToken.bind('World'), 'name')],
      factory: (deps) => `Hello, ${deps.name}`,
    })

    expect(resolveSync(GreetingTask)).toBe('Hello, World')
  })

  it('should use the nearest binding', () => {
    const AgeToken = createToken<number>()

    const PersonTask = createSyncTask({
      using: [as(AgeToken, 'age')],
      factory: (deps) => ({ age: deps.age }),
    })

    const MainTask = createSyncTask({
      using: [
        AgeToken.bind(30),
        as(PersonTask, 'person'),
        as(AgeToken.bind(12), 'childAge'),
        as(PersonTask, 'childPerson'),
      ],
      factory: (deps) => ({
        personAge: deps.person.age,
        childPersonAge: deps.childPerson.age,
      }),
    })

    expect(resolveSync(MainTask)).toEqual({
      personAge: 30,
      childPersonAge: 12,
    })
  })

  it('should use the nearest nested binding', () => {
    const ColorToken = as(createToken<string>(), 'color')

    const ForegroundTask = as(
      createSyncTask({
        using: [ColorToken],
        factory: (deps) => `Foreground color is: ${deps.color}`,
      }),
      'fg'
    )

    const OuterTask = as(
      createSyncTask({
        using: [ColorToken.bind('blue'), ForegroundTask],
        factory: (deps) => `Outer task says: ${deps.fg}`,
      }),
      'outer'
    )

    const MainTask = createSyncTask({
      using: [ColorToken.bind('red'), ForegroundTask, OuterTask],
      factory: (deps) => `Main task says: ${deps.fg}. ${deps.outer}.`,
    })

    expect(resolveSync(MainTask)).toBe(
      'Main task says: Foreground color is: red. Outer task says: Foreground color is: blue.'
    )
  })

  it('should not override bindings in sibling units', () => {
    const FlagToken = createToken<boolean>()

    const TaskA = as(
      createSyncTask({
        using: [as(FlagToken.bind(true), 'flag')],
        factory: (deps) => `Flag is ${deps.flag}`,
      }),
      'taskA'
    )

    const TaskB = as(
      createSyncTask({
        using: [as(FlagToken.bind(false), 'flag')],
        factory: (deps) => `Flag is ${deps.flag}`,
      }),
      'taskB'
    )

    const MainTask = createSyncTask({
      using: [TaskA, TaskB],
      factory: (deps) => `${deps.taskA}; ${deps.taskB}`,
    })

    expect(resolveSync(MainTask)).toBe('Flag is true; Flag is false')
  })

  it('should not override units when declaring new bindings', () => {
    const SizeToken = as(createToken<number>(), 'size')

    const SizeTask = as(
      createSyncTask({
        using: [SizeToken],
        factory: (deps) => deps.size + 10,
      }),
      'sizeTask'
    )

    const MainTask = createSyncTask({
      using: [SizeToken.bind(5), SizeTask, as(SizeToken.bind(20), 'sizeToken')],
      factory: (deps) => ({
        sizeUnitValue: deps.sizeTask,
        sizeTokenValue: deps.sizeToken,
      }),
    })

    expect(resolveSync(MainTask)).toEqual({
      sizeUnitValue: 15,
      sizeTokenValue: 20,
    })
  })

  it('should use the correct binding in nested tasks', () => {
    const ValueToken = as(createToken<number>(), 'value')

    const ValueTask = as(
      createSyncTask({
        using: [ValueToken],
        factory: (deps) => deps.value * 2,
      }),
      'task'
    )

    const FirstTask = as(
      createSyncTask({
        using: [ValueToken.bind(3), ValueTask],
        factory: (deps) => deps.task + 1,
      }),
      'first'
    )

    const SecondTask = as(
      createSyncTask({
        using: [ValueToken.bind(5), ValueTask],
        factory: (deps) => deps.task + 1,
      }),
      'second'
    )

    const MainTask = createSyncTask({
      using: [FirstTask, SecondTask],
      factory: (deps) => `${deps.first}, ${deps.second}`,
    })

    expect(resolveSync(MainTask)).toBe('7, 11')
  })

  it('should execute factory functions only once per binding', () => {
    let callCount = 0

    const NumberToken = as(createToken<number>(), 'number')

    const NumberTask = as(
      createSyncTask({
        using: [NumberToken],
        factory: (deps) => {
          callCount++
          return deps.number * 2
        },
      }),
      'numberTask'
    )

    const InnerTask = as(
      createSyncTask({
        using: [NumberToken.bind(7), NumberTask],
        factory: (deps) => deps.numberTask + 1,
      }),
      'inner'
    )

    const AnotherInnerTask = as(
      createSyncTask({
        using: [NumberTask],
        factory: (deps) => deps.numberTask + 5,
      }),
      'anotherInner'
    )

    const MainTask = createSyncTask({
      using: [NumberToken.bind(5), InnerTask, AnotherInnerTask, NumberTask],
      factory: (deps) => deps.inner + deps.anotherInner + deps.numberTask,
    })

    expect(resolveSync(MainTask)).toBe(
      [7 * 2 + 1, 5 * 2 + 5, 5 * 2].reduce((a, b) => a + b, 0)
    )
    expect(callCount).toBe(2)
  })

  it('should detect dynamic task dependencies correctly', () => {
    const NumberToken = createToken<number>()

    const DynamicTask = createSyncTask({
      using: [as(NumberToken, 'number')],
      factory: (deps) => deps.number * 3,
    })

    const InnerTask = createSyncTask({
      using: [as(DynamicTask, 'dynamic')],
      factory: (deps) => deps.dynamic + 2,
    })

    const MainTask = createSyncTask({
      using: [
        NumberToken.bind(4),
        as(InnerTask, 'first'),
        NumberToken.bind(10),
        as(InnerTask, 'second'),
      ],
      factory: (deps) => deps.first + deps.second,
    })

    expect(resolveSync(MainTask)).toBe(4 * 3 + 2 + (10 * 3 + 2))
  })

  it('should execute factory functions only once per binding with dynamic tasks', () => {
    const NumberToken = createToken<number>()
    let calls = 0

    const DynamicTask = createSyncTask({
      using: [as(NumberToken, 'number')],
      factory: (deps) => deps.number * 3,
    })

    const InnerTask = createSyncTask({
      using: [as(DynamicTask, 'dynamic')],
      factory: (deps) => {
        calls++
        return deps.dynamic + 2
      },
    })

    const MainTask = createSyncTask({
      using: [
        NumberToken.bind(4),
        as(InnerTask, 'first'),
        NumberToken.bind(10),
        as(InnerTask, 'second'),
        as(InnerTask, 'third'),
      ],
      factory: (deps) => deps.first + deps.second + deps.third,
    })

    expect(resolveSync(MainTask)).toBe(4 * 3 + 2 + (10 * 3 + 2) * 2)
    expect(calls).toBe(2)
  })

  it('should allow reusing tokens in different task', () => {
    const ValueToken = createToken<number>()

    const TaskA = as(
      createSyncTask({
        using: [as(ValueToken.bind(10), 'value')],
        factory: (deps) => deps.value * 2,
      }),
      'taskA'
    )

    const TaskB = as(
      createSyncTask({
        using: [as(ValueToken.bind(20), 'value')],
        factory: (deps) => deps.value + 5,
      }),
      'taskB'
    )

    const MainTask = createSyncTask({
      using: [TaskA, TaskB],
      factory: (deps) => ({
        resultA: deps.taskA,
        resultB: deps.taskB,
      }),
    })

    expect(resolveSync(MainTask)).toEqual({
      resultA: 20,
      resultB: 25,
    })
  })
})

describe('Async tokens in async mode', () => {
  it('should keep async tokens as promises in sync mode', () => {
    const AsyncToken = as(createToken<Promise<number>>(), 'token')

    const DependentTask = as(
      createTask({
        using: [AsyncToken],
        factory: (deps) => deps.token.then((value) => value * 3),
      }),
      'dependent'
    )

    const MainTask = createTask({
      using: [AsyncToken.bind(Promise.resolve(7)), DependentTask],
      factory: (deps) => deps.dependent + 1,
    })

    return expect(resolve(MainTask)).resolves.toBe(22)
  })

  it('should execute factory functions only once per binding, even with an intermediate async task', async () => {
    const NumberToken = createToken<number>('number')
    let calls = 0

    const DynamicTask = createTask(
      {
        using: [as(NumberToken, 'number')],
        factory: (deps) => Promise.resolve(deps.number * 3),
      },
      'dynamic'
    )

    const InnerTask = createTask(
      {
        using: [as(DynamicTask, 'dynamic')],
        factory: (deps) => {
          calls++
          return deps.dynamic + 2
        },
      },
      'inner'
    )

    const OtherTask = createTask(
      {
        using: [NumberToken.bind(3), as(InnerTask, 'inner')],
        factory: (deps) => deps.inner + 5,
      },
      'other'
    )

    const MainTask = createTask({
      using: [
        NumberToken.bind(4),
        as(InnerTask, 'first'),
        NumberToken.bind(10),
        as(OtherTask, 'other'),
        as(InnerTask, 'second'),
        as(InnerTask, 'third'),
      ],
      factory: (deps) => deps.first + deps.other + deps.second + deps.third,
    })

    await expect(resolve(MainTask)).resolves.toBe(
      4 * 3 + 2 + (3 * 3 + 2 + 5) + (10 * 3 + 2) * 2
    )
    return expect(calls).toBe(3)
  })
})
