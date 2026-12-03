import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      h3: fileURLToPath(new URL('./tests/h3-shim.ts', import.meta.url))
    }
  },
  test: {
    include: ['tests/**/*.test.ts']
  }
})
