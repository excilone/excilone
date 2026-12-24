import { DuplicateBindingError } from '../errors.js'
import { definition, type TokenDefinition } from './definition.js'
import type { Unit } from './unit.js'

const bindingToken: unique symbol = Symbol.for('@excilone/core:binding-token')

/** A typed input with an optional, variant-specific default. */
export interface Token<T, D = never> extends Unit<T | D, true> {
  /** Create a distinct binding instance. Reuse it to share cache entries across scopes. */
  bind(value: T): Binding<T>
  /** Create a variant whose fallback takes precedence over the token's base default. */
  default<V>(value: V): Token<T, V>
  /** Return a labeled copy while preserving bindings, defaults, and token identity. */
  withTag(tag: string): Token<T, D>
}

/** An explicit value for a token within a scope. */
export interface Binding<T = unknown> {
  /** @internal */
  readonly [bindingToken]: TokenDefinition
  readonly value: T
}

export interface InstalledBinding {
  readonly identity: Binding | symbol
  readonly value: unknown
}

/** Create a token that needs a binding or variant default when resolved. */
export function createToken<T>(): Token<T>
/** Create a token with a base default. Passing undefined explicitly sets a default. */
export function createToken<T>(value: T): Token<T>
export function createToken<T>(...args: [] | [value: T]): Token<T> {
  return createTokenUnit({
    kind: 'token',
    label: 'Token',
    sync: true,
    identity: Symbol(),
    baseFallback: args.length === 0 ? undefined : { identity: Symbol(), value: args[0] },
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
    withTag(tag) {
      return createTokenUnit({ ...token, label: tag })
    },
  })
}

/** Resolve a unit in a child scope where the supplied bindings shadow inherited values. */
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
