import { defineDocs } from 'fumadocs-mdx/macro'

const docs = defineDocs({ dir: '.generated/content' })
export const docsClient = docs.client()
