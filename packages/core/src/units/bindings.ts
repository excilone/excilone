import { DuplicateBindingError } from '../errors.js'
import { definition } from './definition.js'
import type { Unit } from './unit.js'

const bindingToken: unique symbol = Symbol.for('@excilone/core:binding-token')

export interface Token<T> extends Unit<T, true> {
  bind(value: T): Binding<T>
}

export interface Binding<T = unknown> {
  readonly [bindingToken]: Token<T>
  readonly value: T
}

export interface InstalledBinding {
  readonly identity: symbol
  readonly value: unknown
}

export function createToken<T>(tag?: string): Token<T> {
  const token: Token<T> = {
    [definition]: Object.freeze({ kind: 'token', label: tag ?? 'Token', sync: true }),
    bind(value) {
      return Object.freeze({ [bindingToken]: token, value })
    },
  }
  return Object.freeze(token)
}

export function withBindings<T, S extends boolean>(
  unit: Unit<T, S>,
  bindings: readonly Binding[]
): Unit<T, S> {
  const { label, sync } = unit[definition]
  return Object.freeze({
    [definition]: Object.freeze({
      kind: 'scope',
      label: `withBindings(${label})`,
      sync,
      unit,
      bindings: installBindings(bindings),
    }),
  })
}

export function installBindings(bindings: readonly Binding[]) {
  const installed = new Map<Token<unknown>, InstalledBinding>()
  for (const binding of bindings) {
    const token = binding[bindingToken]
    if (installed.has(token)) throw new DuplicateBindingError(token[definition].label)
    installed.set(token, { identity: Symbol(), value: binding.value })
  }
  return installed
}
