import { MissingBindingError, SyncServiceResolutionError } from '../errors.js'
import { definition, type TaskDefinition } from '../units/definition.js'
import type { Unit, UnitKey } from '../units/unit.js'
import { recover } from './error-handlers.js'
import { executeAsync, executeSync } from './execute.js'
import { planUnit } from './plan.js'
import { findBinding, type Scope } from './scope.js'
import { initializeService, type ResolutionLifecycle } from './services.js'

const missingBinding = Symbol()

interface CacheNode {
  children: Map<symbol, CacheNode>
  entry?: { ok: true; value: unknown } | { ok: false; error: unknown }
}

function cacheNode(): CacheNode {
  return { children: new Map() }
}

export function resolveUnit<T, S extends boolean>(
  unit: Unit<T, S>,
  scope: Scope,
  lifecycle?: ResolutionLifecycle
): S extends true ? T : Promise<T> {
  planUnit(unit)
  const cache = new WeakMap<Unit, CacheNode>()

  function cacheSlot(task: Unit, scope: Scope): CacheNode {
    let node = cache.get(task)
    if (!node) {
      node = cacheNode()
      cache.set(task, node)
    }
    for (const token of planUnit(task).tokens) {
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
      case 'service': {
        if (!lifecycle) throw new SyncServiceResolutionError()
        const slot = cacheSlot(unit, scope)
        if (slot.entry?.ok) return slot.entry.value
        const pending = lifecycle.services.acquire(
          current,
          planUnit(unit).serviceDepth,
          async () =>
            initializeService(current, await resolveDependencies(current, scope))
        )
        slot.entry = { ok: true, value: pending }
        lifecycle.track(pending)
        return pending
      }
      case 'task': {
        const slot = cacheSlot(unit, scope)
        if (slot.entry) {
          if (slot.entry.ok) return slot.entry.value
          throw slot.entry.error
        }

        if (current.sync) {
          try {
            const value = evaluateSync(current, scope)
            lifecycle?.track(value)
            slot.entry = { ok: true, value }
            return value
          } catch (error) {
            slot.entry = { ok: false, error }
            throw error
          }
        }

        const pending = evaluateAsync(current, scope)
        slot.entry = { ok: true, value: pending }
        // Sync consumers may ignore a dependency's promise. Keep the rejection for
        // later consumers without reporting an unhandled rejection in that case.
        if (lifecycle) lifecycle.track(pending)
        else void pending.catch(() => undefined)
        return pending
      }
    }
  }

  function evaluateSync(task: TaskDefinition, scope: Scope): unknown {
    if (task.recovery) {
      try {
        return evaluate(task.recovery.source, scope)
      } catch (error) {
        return recover(task.recovery.handlers, error)
      }
    }
    const values: Record<UnitKey, unknown> = Object.create(null)
    for (const [key, dependency] of task.dependencies) {
      values[key] = evaluate(dependency, scope)
    }
    return executeSync(task, values)
  }

  async function evaluateAsync(task: TaskDefinition, scope: Scope): Promise<unknown> {
    if (task.recovery) {
      try {
        return await evaluate(task.recovery.source, scope)
      } catch (error) {
        return recover(task.recovery.handlers, error)
      }
    }
    return executeAsync(task, await resolveDependencies(task, scope))
  }

  async function resolveDependencies(
    unit: Pick<TaskDefinition, 'dependencies'>,
    scope: Scope
  ) {
    const values: Record<UnitKey, unknown> = Object.create(null)
    for (const [key, dependency] of unit.dependencies) {
      const value = evaluate(dependency, scope)
      values[key] = dependency[definition].sync ? value : await value
    }
    return values
  }

  return evaluate(unit, scope) as S extends true ? T : Promise<T>
}
