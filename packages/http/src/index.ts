import {
  type Container,
  createTask,
  createToken,
  type Dependencies,
  type ResolvedDependencies,
} from '@excilone/core'
import type { Static, TObject, TSchema } from '@sinclair/typebox'
import { Elysia, type ResolvePath } from 'elysia'

// biome-ignore lint/performance/noBarrelFile: route schemas use Elysia's builders
export { t } from 'elysia'

export const RequestToken = createToken<Request>('HTTP request')

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS'

interface RouteContext<
  Path extends string,
  Params extends TObject | undefined,
  Query extends TObject | undefined,
  Body extends TSchema | undefined,
> {
  readonly request: Request
  readonly params: Params extends TObject ? Static<Params> : ResolvePath<Path>
  readonly query: Query extends TObject ? Static<Query> : unknown
  readonly body: Body extends TSchema ? Static<Body> : unknown
}

export interface RouteOptions<
  Path extends string,
  Response extends TSchema,
  Params extends TObject | undefined,
  Query extends TObject | undefined,
  Body extends TSchema | undefined,
  D extends Dependencies,
> {
  params?: Params
  query?: Query
  body?: Body
  response: Response
  using?: D
  handler: (
    context: RouteContext<Path, Params, Query, Body>,
    deps: ResolvedDependencies<D, false>
  ) => NoInfer<Static<Response>> | Promise<NoInfer<Static<Response>>>
}

export function createHttpApp({ container }: { container: Container }) {
  const app = new Elysia()

  function route<
    const Path extends string,
    Response extends TSchema,
    Params extends TObject | undefined = undefined,
    Query extends TObject | undefined = undefined,
    Body extends TSchema | undefined = undefined,
    D extends Dependencies = Record<never, never>,
  >(
    method: Method,
    path: Path,
    options: RouteOptions<Path, Response, Params, Query, Body, D>
  ) {
    const context = createToken<RouteContext<Path, Params, Query, Body>>(
      `${method} ${path}`
    )
    const dependencies = createTask({
      using: options.using ?? ({} as D),
      factory: (values) => values,
    })
    const handler = options.handler
    const task = createTask({
      using: { context, dependencies },
      factory: ({ context, dependencies }) => handler(context, dependencies),
    })

    app.route(
      method,
      path,
      ({ request, params, query, body }) => {
        // Elysia decodes the inputs, but its generic context cannot express that here.
        const input = { request, params, query, body } as unknown as RouteContext<
          Path,
          Params,
          Query,
          Body
        >
        return container.get(task, {
          bindings: [RequestToken.bind(request), context.bind(input)],
        })
      },
      {
        params: options.params,
        query: options.query,
        body: options.body,
        response: options.response,
      }
    )
    return http
  }

  const http = {
    route,
    get<
      const Path extends string,
      Response extends TSchema,
      Params extends TObject | undefined = undefined,
      Query extends TObject | undefined = undefined,
      Body extends TSchema | undefined = undefined,
      D extends Dependencies = Record<never, never>,
    >(path: Path, options: RouteOptions<Path, Response, Params, Query, Body, D>) {
      return route('GET', path, options)
    },
    fetch(request: Request): Promise<Response> {
      return app.handle(request)
    },
  }
  return http
}
