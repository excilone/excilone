import { CycleError } from '../errors.js'
import { definition, type TokenDefinition } from '../units/definition.js'
import type { Unit } from '../units/unit.js'

const planned = new WeakMap<Unit, readonly TokenDefinition[]>()

export function requiredTokens(unit: Unit, visiting = new Set<Unit>()) {
  const existing = planned.get(unit)
  if (existing) return existing

  if (visiting.has(unit)) {
    throw new CycleError([...visiting, unit].map((node) => node[definition].label))
  }

  visiting.add(unit)
  const current = unit[definition]
  const tokens = new Set<TokenDefinition>()
  switch (current.kind) {
    case 'token':
      tokens.add(current)
      break
    case 'scope':
      for (const token of requiredTokens(current.unit, visiting)) {
        if (!current.bindings.has(token.identity)) tokens.add(token)
      }
      break
    case 'task':
      for (const [, dependency] of current.dependencies) {
        for (const token of requiredTokens(dependency, visiting)) tokens.add(token)
      }
      break
  }
  visiting.delete(unit)

  const result = [...tokens]
  planned.set(unit, result)
  return result
}
