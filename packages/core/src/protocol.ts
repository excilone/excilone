export const UnitId = Symbol.for('@excilone/core:id')
export const UnitResolve = Symbol.for('@excilone/core:resolve')
export const UnitDispose = Symbol.for('@excilone/core:dispose')
export const UnitOptions = Symbol.for('@excilone/core:options')

export interface UnitOptions<T, S extends boolean> {
  /**
   * Indicates whether the unit is synchronous or asynchronous. Synchronous units are resolved immediately, while asynchronous units are resolved using a generator.
   * @default false
   */
  sync?: S
  /**
   * Force the unit to be re-evaluated in the resolver.
   * @default false
   */
  force?: boolean
  /**
   * This function is called when the unit is disposed, allowing to perform any necessary cleanup.
   * @param value The result of the unit resolution.
   */
  dispose?: (value: T) => void
}

export type UnitExecutor<T> = (() => T | Promise<T>) & { sync: boolean }

export type UnitGenerator<T> = Generator<UnitExecutor<unknown>, T, unknown>

export interface Unit<T = any | never, S extends boolean = boolean> {
  [UnitId]: symbol
  [UnitResolve](ctx: UnitScope<T>): UnitGenerator<T>
  [UnitOptions]: UnitOptions<T, S>
}

export interface UnitScope<T> {
  getDependency<DType>(unit: Unit<DType>): UnitGenerator<DType>

  bump(): void
  update(value: T): void
  execute(fn: () => T | Promise<T>, sync: boolean): UnitExecutor<T>

  [Symbol.dispose](): void
}

export function createUnit<T, S extends boolean>(
  id: symbol,
  resolve: (ctx: UnitScope<T>) => UnitGenerator<T>,
  options: UnitOptions<T, S>
): Unit<T, S> {
  return {
    [UnitId]: id,
    [UnitResolve]: resolve,
    [UnitOptions]: options,
  }
}
