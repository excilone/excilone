import { DuplicateBindingError } from '../errors.js'
import { definition, type TokenDefinition } from './definition.js'
import type { Unit } from './unit.js'

const bindingToken: unique symbol = Symbol.for('@excilone/core:binding-token')

export interface Token<T, D = never> extends Unit<T | D, true> {
  bind(value: T): Binding<T>
  default<V>(value: V): Token<T, V>
}

export interface Binding<T = unknown> {
  readonly [bindingToken]: TokenDefinition
  readonly value: T
}

export interface InstalledBinding {
  readonly identity: Binding | symbol
  readonly value: unknown
}

export function createToken<T>(tag?: string): Token<T> {
  return createTokenUnit({
    kind: 'token',
    label: tag ?? 'Token',
    sync: true,
    identity: Symbol(),
  })
}

function createTokenUnit<T, D>(token: TokenDefinition): Token<T, D> {
  return Object.freeze<Token<T, D>>({
    [definition]: Object.freeze(token),
    bind(value) {
      return Object.freeze({ [bindingToken]: token, value })
    },
    default(value) {
      return createTokenUnit({ ...token, fallback: { identity: Symbol(), value } })
    },
  })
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
  const installed = new Map<symbol, InstalledBinding>()
  for (const binding of bindings) {
    const token = binding[bindingToken]
    if (installed.has(token.identity)) throw new DuplicateBindingError(token.label)
    installed.set(token.identity, { identity: binding, value: binding.value })
  }
  return installed
}
