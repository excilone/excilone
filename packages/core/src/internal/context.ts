import { CycleError } from '../errors.js'
import { type Unit, UnitId, type UnitScope } from '../protocol.js'
import { getValue } from './resolver.js'

export interface Context {
  has<T>(unit: Unit<T>): boolean
  get<T>(unit: Unit<T>): T | undefined

  isUpToDate<T>(unit: Unit<T>): boolean
  createScope<T>(unit: Unit<T>, context: Context): UnitScope<T>
}

interface Change<T> {
  update: Map<symbol, T>
  delete: Set<symbol>
}

interface Node {
  context: Change<unknown>
  versions: Change<[number, symbol]>
}

export function createContext(): Context {
  const context = new Map<symbol, unknown>()
  // This map only tracks binding versions, the current level is determined by the current index in the stack.
  // The version is a symbol that changes every time the token is updated, thus allowing to track changes even if is updated in the same level.
  // Map<token, [level, version]>
  const versions = new Map<symbol, [number, symbol]>()
  // This map tracks the units that depend on a scoped unit, directly or indirectly, with the version of the unit used when the dependency was resolved.
  // Map<unit, Map<dependency, [level, version]>>
  const scopedDeps = new Map<symbol, Map<symbol, [number, symbol]>>()
  const stack: Node[] = []
  const resolving = new Set<symbol>()

  return {
    has(unit) {
      return context.has(unit[UnitId])
    },
    get<T>(unit: Unit<T>) {
      return context.get(unit[UnitId]) as T | undefined
    },

    isUpToDate(unit) {
      const deps = scopedDeps.get(unit[UnitId])
      if (!deps) return true

      for (const [token, [, version]] of deps) {
        if (versions.get(token)?.[1] !== version) return false
      }

      return true
    },
    createScope<T>(unit: Unit<T>, ctx: Context) {
      const id = unit[UnitId]
      const deps = new Map<symbol, [number, symbol]>()

      if (resolving.has(id))
        throw new CycleError([...resolving, id].map((id) => id.toString()))
      resolving.add(id)

      stack.push({
        context: { update: new Map(), delete: new Set() },
        versions: { update: new Map(), delete: new Set() },
      })

      return {
        [Symbol.dispose]: () => {
          resolving.delete(id)
          const node = stack.pop()
          if (!node) return

          for (const [id, version] of node.versions.update) versions.set(id, version)
          for (const id of node.versions.delete) versions.delete(id)

          for (const [id, val] of node.context.update) context.set(id, val)
          for (const id of node.context.delete) context.delete(id)
        },

        getDependency: function* (dep) {
          const value = yield* getValue(dep, ctx)

          const depId = dep[UnitId]
          const version = versions.get(depId)
          if (version) deps.set(depId, version)

          for (const [token, state] of scopedDeps.get(depId) ?? [])
            if (!deps.has(token)) deps.set(token, state)

          return value
        },
        bump() {
          const parent = stack.at(-2)
          if (parent) {
            const version = versions.get(id)
            if (version) parent.versions.update.set(id, version)
            else parent.versions.delete.add(id)

            if (context.has(id)) parent.context.update.set(id, context.get(id))
            else parent.context.delete.add(id)

            versions.set(id, [stack.length - 2, Symbol()])
          }
        },
        update(v: T) {
          if (deps.size > 0) {
            scopedDeps.set(id, deps)
            const values = deps.values()
            const first = values.next()
            let level = first.value?.[0] as number

            if (!first.done)
              level = values.reduce((min, [level]) => Math.min(min, level), level)

            const node = stack.at(level)
            if (node) {
              if (context.has(id)) node.context.update.set(id, context.get(id))
              else node.context.delete.add(id)
            }
          }

          context.set(id, v)
        },
        execute(fn, sync) {
          return Object.assign(fn, { sync })
        },
      }
    },
  }
}
