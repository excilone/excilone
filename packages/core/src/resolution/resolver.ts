import { MissingBindingError } from '../errors.js'
import { definition, type TaskDefinition } from '../units/definition.js'
import type { Unit, UnitKey } from '../units/unit.js'
import { recover } from './error-handlers.js'
import { executeAsync, executeSync } from './execute.js'
import { requiredTokens } from './plan.js'
import { findBinding, type Scope } from './scope.js'

const missingBinding = Symbol()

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
      const identity = findBinding(scope, token)?.identity ?? missingBinding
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
      case 'token': {
        const binding = findBinding(scope, current)
        if (!binding) throw new MissingBindingError(current.label)
        return binding.value
      }
      case 'scope':
        return evaluate(current.unit, { bindings: current.bindings, parent: scope })
      case 'task': {
        const slot = cacheSlot(unit, scope)
        if (slot.entry) return slot.entry.value

        if (current.sync) {
          const value = evaluateSync(current, scope)
          slot.entry = { value }
          return value
        }

        const { errorHandlers } = current
        const result = evaluateAsync(current, scope)
        const pending = errorHandlers
          ? result.catch((error) => recover(errorHandlers, error))
          : result
        slot.entry = { value: pending }
        // The original promise still rejects for consumers, including sync factories.
        void pending.catch(() => {
          delete slot.entry
        })
        return pending
      }
    }
  }

  function evaluateSync(task: TaskDefinition, scope: Scope): unknown {
    try {
      const values: Record<UnitKey, unknown> = Object.create(null)
      for (const [key, dependency] of task.dependencies) {
        values[key] = evaluate(dependency, scope)
      }
      return executeSync(task, values)
    } catch (error) {
      if (task.errorHandlers) return recover(task.errorHandlers, error)
      throw error
    }
  }

  async function evaluateAsync(task: TaskDefinition, scope: Scope): Promise<unknown> {
    const values: Record<UnitKey, unknown> = Object.create(null)
    for (const [key, dependency] of task.dependencies) {
      const value = evaluate(dependency, scope)
      values[key] = dependency[definition].sync ? value : await value
    }
    return executeAsync(task, values)
  }

  return evaluate(unit, scope) as S extends true ? T : Promise<T>
}
