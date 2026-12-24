import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import matter from 'gray-matter'
import { gte, rcompare, valid } from 'semver'
import { Application, Converter, ReflectionKind } from 'typedoc'

const appDir = fileURLToPath(new URL('../', import.meta.url))
const repository = resolve(appDir, '../..')
const generated = join(appDir, '.generated')
const packages = JSON.parse(await readFile(join(appDir, 'packages.json'), 'utf8'))
const github = 'https://github.com/excilone/excilone'

function git(...args) {
  return execFileSync('git', args, { cwd: repository, encoding: 'utf8' }).trimEnd()
}

async function filesIn(directory, extension) {
  return (await readdir(directory, { recursive: true }))
    .filter((path) => path.endsWith(extension))
    .sort()
}

async function write(path, contents) {
  await mkdir(resolve(path, '..'), { recursive: true })
  await writeFile(path, contents)
}

function trackedFiles(ref, directory) {
  return git('ls-tree', '-r', '--name-only', ref, '--', `${directory}/`)
    .split('\n')
    .filter(Boolean)
}

async function publishedVersions(pkg) {
  const prefix = `${pkg.name}@`
  const versions = git('tag', '--list', `${prefix}*`)
    .split('\n')
    .map((tag) => tag.slice(prefix.length))
    .filter(
      (version) =>
        valid(version) && !version.includes('-') && gte(version, pkg.firstVersion)
    )
    .sort(rcompare)

  if (process.env.DOCS_VERIFY_NPM === '1') {
    const response = await fetch(
      `https://registry.npmjs.org/${encodeURIComponent(pkg.name)}`,
      {
        headers: { Accept: 'application/vnd.npm.install-v1+json' },
        signal: AbortSignal.timeout(20_000),
      }
    )
    if (!response.ok)
      throw new Error(`npm lookup for ${pkg.name} failed: ${response.status}`)
    const registry = await response.json()
    return versions.filter((version) => Object.hasOwn(registry.versions, version))
  }
  return versions
}

async function guideFiles(pkg, version, ref) {
  const working = `content/next/${pkg.id}`
  const tagged = `apps/docs/${working}`
  if (version === 'next') {
    return Promise.all(
      (await filesIn(join(appDir, working), '.mdx')).map(async (name) => [
        name,
        await readFile(join(appDir, working, name), 'utf8'),
      ])
    )
  }

  const files = trackedFiles(ref, tagged).filter((path) => path.endsWith('.mdx'))
  if (files.length > 0) {
    return files.map((path) => [
      posix.relative(tagged, path),
      git('show', `${ref}:${path}`),
    ])
  }
  const archive = join(appDir, 'content/releases', pkg.id, version)
  return Promise.all(
    (await filesIn(archive, '.mdx')).map(async (name) => [
      name,
      await readFile(join(archive, name), 'utf8'),
    ])
  )
}

async function apiFiles(pkg, ref, version) {
  const temp = await mkdtemp(join(generated, 'api-'))
  const source = version === 'next' ? repository : join(temp, 'snapshot')
  const entryPoints = Object.keys(pkg.entryPoints).map((file) =>
    join(source, pkg.directory, file)
  )
  const out = join(temp, 'markdown')
  try {
    if (version !== 'next') {
      for (const file of trackedFiles(ref, pkg.directory).filter((path) =>
        path.endsWith('.ts')
      )) {
        await write(join(source, file), git('show', `${ref}:${file}`))
      }
    }

    const tsconfig = join(temp, 'tsconfig.json')
    await writeFile(
      tsconfig,
      JSON.stringify({
        compilerOptions: {
          target: 'esnext',
          module: 'esnext',
          moduleResolution: 'bundler',
          strict: true,
          skipLibCheck: true,
          types: [],
        },
        files: entryPoints,
      })
    )
    const app = await Application.bootstrapWithPlugins({
      plugin: ['typedoc-plugin-markdown'],
      entryPoints,
      tsconfig,
      name: `${pkg.name} API`,
      readme: 'none',
      excludeInternal: true,
      excludeExternals: true,
      disableGit: true,
      basePath: join(source, pkg.directory),
      sourceLinkTemplate: `${github}/blob/${ref}/${pkg.directory}/src/{path}#L{line}`,
      hideBreadcrumbs: true,
      hidePageHeader: true,
      useCodeBlocks: true,
      out,
    })
    if (version !== 'next' && (pkg.legacyInternalMembers?.length ?? 0) > 0) {
      // Older tags predate the @internal annotations on these symbol keys.
      const internal = new Set(pkg.legacyInternalMembers)
      app.converter.on(Converter.EVENT_RESOLVE_BEGIN, ({ project }) => {
        for (const property of project.getReflectionsByKind(ReflectionKind.Property)) {
          if (internal.has(property.name)) project.removeReflection(property)
        }
      })
    }
    const project = await app.convert()
    if (!project || app.logger.hasErrors())
      throw new Error(`TypeDoc failed for ${pkg.name} ${version}`)
    await app.generateOutputs(project)
    if (app.logger.hasErrors())
      throw new Error(`TypeDoc could not write ${pkg.name} ${version}`)

    return await Promise.all(
      (await filesIn(out, '.md')).map(async (name) => [
        name,
        await readFile(join(out, name), 'utf8'),
      ])
    )
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

function slug(file) {
  return file
    .replace(/\.(md|mdx)$/, '')
    .replace(/(^|\/)index$/, '$1')
    .replace(/\/$/, '')
}

function apiSlug(file) {
  if (/^readme\.md$/i.test(file)) return 'api'
  return `api/${
    file
      .replace(/^src\//, '')
      .replace(/(^|\/)readme\.md$/i, '$1')
      .replace(/\/$/, '')
      .replace(/\.md$/, '')
      .toLowerCase() || 'exports'
  }`
}

function apiTitle(file, pkg) {
  const path = file.replace(/\.md$/, '')
  if (/^readme$/i.test(path)) return 'API reference'
  const entry = Object.entries(pkg.entryPoints).find(
    ([name]) => `${name.replace(/\/index\.ts$/, '').replace(/\.ts$/, '')}/README` === path
  )
  return entry?.[1] ?? posix.basename(path)
}

function stripForSearch(contents) {
  return contents
    .replace(/\]\([^)]+\)/g, ']')
    .replace(/<[^>\n]+>/g, ' ')
    .replace(/[*#`[\]|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

async function buildVersion(pkg, version, ref) {
  const base = `/docs/${pkg.id}/${version}`
  const pages = []
  const search = []
  async function addPage(path, source, extension) {
    const { data, content } = matter(source)
    if (!data.title) throw new Error(`A title is required for ${base}/${path}`)
    const url = `${base}/${path ? `${path}/` : ''}`
    const metadata = {
      path,
      url,
      title: data.title,
      description: data.description ?? '',
      order: data.order ?? 90,
    }
    const file = posix.join(pkg.id, version, path, `index.${extension}`)
    pages.push({ ...metadata, file })
    search.push({ ...metadata, text: stripForSearch(content) })
    await write(join(generated, 'content', file), source)
  }

  const guides = await guideFiles(pkg, version, ref)
  if (!guides.some(([file]) => file === 'index.mdx')) {
    throw new Error(`Missing guide index for ${pkg.name} ${version}`)
  }
  for (const [file, contents] of guides) await addPage(slug(file), contents, 'mdx')

  const api = await apiFiles(pkg, ref, version)
  const paths = new Set(api.map(([file]) => file))
  for (const [file, original] of api) {
    const path = apiSlug(file)
    const title = apiTitle(file, pkg)
    const body =
      path === 'api'
        ? original.replace(/\[[^\]\n]+\]\(([^#()\s]+\.md)\)/g, (match, linked) =>
            paths.has(linked) ? `[${apiTitle(linked, pkg)}](${linked})` : match
          )
        : original
    const contents = body
      .replace(/^# .+\n+/, '')
      .replace(/\]\(([^#()\s]+\.md)(#[^)\s]*)?\)/g, (match, linked, hash = '') => {
        const target = posix.normalize(posix.join(posix.dirname(file), linked))
        return paths.has(target) ? `](${base}/${apiSlug(target)}/${hash})` : match
      })
    await addPage(
      path,
      matter.stringify(contents, { title, order: path === 'api' ? 80 : 90 }),
      'md'
    )
  }
  if (!pages.some((page) => page.path === 'api'))
    throw new Error(`Missing API index for ${pkg.name}`)

  await write(
    join(generated, 'public/search', pkg.id, `${version}.json`),
    JSON.stringify(search)
  )
  pages.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
  return { id: version, ref, pages }
}

await rm(generated, { recursive: true, force: true })
await mkdir(generated, { recursive: true })
await cp(join(appDir, 'public'), join(generated, 'public'), { recursive: true })
const manifest = []
for (const pkg of packages) {
  const stable = await publishedVersions(pkg)
  const versions = []
  for (const id of stable) {
    versions.push(
      await buildVersion(pkg, id, git('rev-parse', `${pkg.name}@${id}^{commit}`))
    )
  }
  versions.push(await buildVersion(pkg, 'next', git('rev-parse', 'HEAD')))
  manifest.push({
    id: pkg.id,
    name: pkg.name,
    description: pkg.description,
    latest: stable[0] ?? 'next',
    versions,
  })
}
await write(join(generated, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
