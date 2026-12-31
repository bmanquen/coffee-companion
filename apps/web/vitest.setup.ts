import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// Unmount React trees between tests so they don't leak into one another.
afterEach(() => {
  cleanup()
})
