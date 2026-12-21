import type { TaskDefinition } from '../units/definition.js'
import type { UnitKey } from '../units/unit.js'
import { executionError } from './error-handlers.js'

export function executeSync(task: TaskDefinition, values: Record<UnitKey, unknown>) {
  try {
    return task.factory(values)
  } catch (error) {
    throw executionError(task.label, error)
  }
}

export async function executeAsync(
  task: TaskDefinition,
  values: Record<UnitKey, unknown>
) {
  try {
    return await task.factory(values)
  } catch (error) {
    throw executionError(task.label, error)
  }
}
