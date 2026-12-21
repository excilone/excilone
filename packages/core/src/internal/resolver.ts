import { ExciloneError, ExecutionError } from '../errors.js'
import {
  type Unit,
  type UnitGenerator,
  UnitId,
  UnitOptions,
  UnitResolve,
} from '../protocol.js'
import type { Context } from './context.js'

export function* getValue<T>(unit: Unit<T>, context: Context): UnitGenerator<T> {
  if (context.has(unit) && context.isUpToDate(unit) && unit[UnitOptions].force !== true)
    return context.get(unit) as T

  try {
    using scope = context.createScope(unit, context)
    return yield* unit[UnitResolve](scope)
  } catch (error) {
    if (error instanceof ExciloneError) throw error
    throw new ExecutionError(unit[UnitId].toString(), error)
  }
}
