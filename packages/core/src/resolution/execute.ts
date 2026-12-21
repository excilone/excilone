import { ExciloneError, ExecutionError } from '../errors.js'
import type { TaskDefinition } from '../units/definition.js'
import type { UnitKey } from '../units/unit.js'

export function executeSync(task: TaskDefinition, values: Record<UnitKey, unknown>) {
  try {
    return task.factory(values)
  } catch (error) {
    throw executionError(task, error)
  }
}

export async function executeAsync(
  task: TaskDefinition,
  values: Record<UnitKey, unknown>
) {
  try {
    return await task.factory(values)
  } catch (error) {
    throw executionError(task, error)
  }
}

function executionError(task: TaskDefinition, error: unknown) {
  return error instanceof ExciloneError ? error : new ExecutionError(task.label, error)
}
