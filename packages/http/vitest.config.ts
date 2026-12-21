import { fileURLToPath } from 'node:url'
import { defineConfig, mergeConfig } from 'vitest/config'
import baseConfig from '../../vitest.config.js'

export default mergeConfig(
  baseConfig,
  defineConfig({
    resolve: {
      alias: {
        '@excilone/core': fileURLToPath(new URL('../core/src/index.ts', import.meta.url)),
      },
    },
    test: {
      name: 'http',
    },
  })
)
