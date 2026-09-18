import {webcrypto} from "crypto"
if (!globalThis.crypto) {
  globalThis.crypto = {}
}
if (!globalThis.crypto.subtle) {
  globalThis.crypto.subtle = webcrypto.subtle
}

import "@testing-library/jest-dom"
import {afterEach, vi} from "vitest"
import {cleanup} from "@testing-library/react"

afterEach(() => {
  cleanup()
})

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})
