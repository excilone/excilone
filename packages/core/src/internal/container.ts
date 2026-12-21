import type { Unit, UnitExecutor, UnitGenerator } from '../protocol.js'
import { createContext } from './context.js'
import { getValue } from './resolver.js'

export interface Container<S extends boolean> {
  get<T, USync extends boolean>(
    unit: Unit<T, USync>
  ): S extends true ? (USync extends true ? T : Promise<T>) : Promise<T>
}

export function createContainer(sync: false): Container<false>
export function createContainer(sync: true): Container<true>
export function createContainer(sync: boolean): Container<boolean> {
  return {
    get<T, USync extends boolean>(unit: Unit<T, USync>) {
      const ctx = createContext()
      const generator = getValue(unit, ctx)

      try {
        if (sync)
          return executeSync(generator, generator.next()) as USync extends true
            ? T
            : Promise<T>

        return execute(generator, generator.next()) as USync extends true ? T : Promise<T>
      } catch (error) {
        if (sync) throw error
        return Promise.reject(error) as USync extends true ? T : Promise<T>
      }
    },
  }
}

async function execute<T>(
  generator: UnitGenerator<T>,
  result: IteratorResult<UnitExecutor<T>>
): Promise<T> {
  if (result.done) return result.value
  try {
    const value = result.value.sync ? result.value() : await result.value()

    return execute(generator, generator.next(value)) as T
  } catch (error) {
    return execute(generator, generator.throw(error)) as T
  }
}

function executeSync<T>(
  generator: UnitGenerator<T>,
  result: IteratorResult<UnitExecutor<T>>
): T {
  if (result.done) return result.value
  try {
    const fn = result.value
    const value = fn.sync ? fn() : Promise.resolve(fn())
    return executeSync(generator, generator.next(value)) as T
  } catch (error) {
    return executeSync(generator, generator.throw(error)) as T
  }
}
