import { CycleError } from '../errors.js'
import { definition, type TokenDefinition } from '../units/definition.js'
import type { Unit } from '../units/unit.js'

interface UnitPlan {
  readonly tokens: readonly TokenDefinition[]
  readonly serviceDepth: number
}

const planned = new WeakMap<Unit, UnitPlan>()

export function planUnit(unit: Unit, visiting = new Set<Unit>()): UnitPlan {
  const existing = planned.get(unit)
  if (existing) return existing

  if (visiting.has(unit)) {
    throw new CycleError([...visiting, unit].map((node) => node[definition].label))
  }

  visiting.add(unit)
  const current = unit[definition]
  const tokens = new Set<TokenDefinition>()
  let serviceDepth = 0
  switch (current.kind) {
    case 'token':
      tokens.add(current)
      break
    case 'scope': {
      const child = planUnit(current.unit, visiting)
      for (const token of child.tokens) {
        if (!current.bindings.has(token.identity)) tokens.add(token)
      }
      serviceDepth = child.serviceDepth
      break
    }
    case 'service':
    case 'task':
      for (const [, dependency] of current.dependencies) {
        const child = planUnit(dependency, visiting)
        for (const token of child.tokens) tokens.add(token)
        serviceDepth = Math.max(serviceDepth, child.serviceDepth)
      }
      if (current.kind === 'service') serviceDepth++
      break
  }
  visiting.delete(unit)

  const result = { tokens: [...tokens], serviceDepth }
  planned.set(unit, result)
  return result
}
