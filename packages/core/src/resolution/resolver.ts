import { ExciloneError, ExecutionError } from '../errors.js'
import type { Token } from '../units/bindings.js'
import { definition, type UnitDefinition } from '../units/definition.js'
import type { Unit, UnitKey } from '../units/unit.js'
import { requiredTokens } from './plan.js'
import { lookupBinding, type Scope } from './scope.js'

type TaskDefinition = Extract<UnitDefinition, { kind: 'task' }>

interface CacheNode {
  children: Map<symbol, CacheNode>
  entry?: { value: unknown }
}

function cacheNode(): CacheNode {
  return { children: new Map() }
}

export function resolveUnit<T, S extends boolean>(
  unit: Unit<T, S>,
  scope: Scope
): S extends true ? T : Promise<T> {
  requiredTokens(unit)
  const cache = new WeakMap<Unit, CacheNode>()

  function cacheSlot(task: Unit, scope: Scope): CacheNode {
    let node = cache.get(task)
    if (!node) {
      node = cacheNode()
      cache.set(task, node)
    }
    for (const token of requiredTokens(task)) {
      const { identity } = lookupBinding(scope, token)
      let child: CacheNode | undefined = node.children.get(identity)
      if (!child) {
        child = cacheNode()
        node.children.set(identity, child)
      }
      node = child
    }
    return node
  }

  function evaluate(unit: Unit, scope: Scope): unknown {
    const current = unit[definition]
    switch (current.kind) {
      case 'token':
        return lookupBinding(scope, unit as Token<unknown>).value
      case 'scope':
        return evaluate(current.unit, { bindings: current.bindings, parent: scope })
      case 'task': {
        const slot = cacheSlot(unit, scope)
        if (slot.entry) return slot.entry.value

        if (current.sync) {
          const values: Record<UnitKey, unknown> = Object.create(null)
          for (const [key, dependency] of current.dependencies) {
            values[key] = evaluate(dependency, scope)
          }
          const value = invoke(current, values)
          slot.entry = { value }
          return value
        }

        const pending = executeAsync(current, scope)
        slot.entry = { value: pending }
        // The original promise still rejects for consumers, including sync factories.
        void pending.catch(() => {
          delete slot.entry
        })
        return pending
      }
    }
  }

  async function executeAsync(task: TaskDefinition, scope: Scope): Promise<unknown> {
    const values: Record<UnitKey, unknown> = Object.create(null)
    for (const [key, dependency] of task.dependencies) {
      const value = evaluate(dependency, scope)
      values[key] = dependency[definition].sync ? value : await value
    }
    try {
      return await task.factory(values)
    } catch (error) {
      throw executionError(task, error)
    }
  }

  return evaluate(unit, scope) as S extends true ? T : Promise<T>
}

function invoke(task: TaskDefinition, values: Record<UnitKey, unknown>): unknown {
  try {
    return task.factory(values)
  } catch (error) {
    throw executionError(task, error)
  }
}

function executionError(task: TaskDefinition, error: unknown) {
  return error instanceof ExciloneError ? error : new ExecutionError(task.label, error)
}
