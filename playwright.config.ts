import { defineConfig } from '@playwright/test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

const baseURL = 'http://127.0.0.1:4273'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: { baseURL, channel: 'chrome', locale: 'es-CO' },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4273 --strictPort',
    url: baseURL,
    env: { ENLACE_DATA_DIR: join(tmpdir(), 'enlace-e2e-' + randomUUID()), ENLACE_DISABLE_PUSH: '1' },
    reuseExistingServer: false,
  },
})
