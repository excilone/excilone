import { CycleError } from '../errors.js'
import { definition, type TokenDefinition } from '../units/definition.js'
import type { Unit } from '../units/unit.js'

interface UnitPlan {
  readonly tokens: readonly TokenDefinition[]
  readonly serviceDepth: number
  readonly hasLocalServices: boolean
}

export type Planner = (unit: Unit) => UnitPlan

export const planUnit = createPlanner()

export function createPlanner(globals?: ReadonlySet<Unit>): Planner {
  const planned = new WeakMap<Unit, UnitPlan>()

  return function plan(unit: Unit, visiting = new Set<Unit>()): UnitPlan {
    const existing = planned.get(unit)
    if (existing) return existing

    if (visiting.has(unit)) {
      throw new CycleError([...visiting, unit].map((node) => node[definition].label))
    }

    visiting.add(unit)
    const current = unit[definition]
    const tokens = new Set<TokenDefinition>()
    let serviceDepth = 0
    let hasLocalServices = false
    switch (current.kind) {
      case 'token':
        tokens.add(current)
        break
      case 'scope': {
        const child = plan(current.unit, visiting)
        for (const token of child.tokens) {
          if (!current.bindings.has(token.identity)) tokens.add(token)
        }
        serviceDepth = child.serviceDepth
        hasLocalServices = child.hasLocalServices
        break
      }
      case 'service':
      case 'task':
        for (const [, dependency] of current.dependencies) {
          const child = plan(dependency, visiting)
          for (const token of child.tokens) tokens.add(token)
          serviceDepth = Math.max(serviceDepth, child.serviceDepth)
          hasLocalServices ||= child.hasLocalServices
        }
        if (current.kind === 'service') {
          serviceDepth++
          if (globals?.has(unit)) tokens.clear()
          else hasLocalServices = true
        }
        break
    }
    visiting.delete(unit)

    const result = { tokens: [...tokens], serviceDepth, hasLocalServices }
    planned.set(unit, result)
    return result
  }
}
