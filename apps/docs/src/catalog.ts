// biome-ignore lint/correctness/useImportExtensions: this is generated JSON, not JavaScript.
import versions from '../.generated/manifest.json'

export const packages = versions
export const [core] = packages
export type Package = (typeof packages)[number]
export type Version = Package['versions'][number]
export type Page = Version['pages'][number]

export function findVersion(pkg: Package, id: string) {
  return pkg.versions.find((version) => version.id === id)
}

export function findPage(version: Version, path: string) {
  return version.pages.find((page) => page.path === path)
}

export function asset(path: string) {
  return `${import.meta.env.BASE_URL}${path}`
}
