import {describe, it, expect, afterEach} from "vitest"
import {renderHook} from "@testing-library/react"
import {createTestHolster} from "../../__tests__/setup.js"
import {MEDIA_MESSAGE} from "../../media.js"
import {useServeMedia} from "../useServeMedia.js"

// Stands in for navigator.serviceWorker, keeping the hook's listener so the
// tests can send it the worker's messages.
const fakeWorker = () => {
  const worker = {
    listener: null,
    addEventListener: (type, listener) => (worker.listener = listener),
    removeEventListener: () => (worker.listener = null),
    startMessages: () => {},
  }
  Object.defineProperty(navigator, "serviceWorker", {
    value: worker,
    configurable: true,
  })
  return worker
}

// Sends the hook what the worker would, and resolves with its answer.
const request = (worker, ref, range = null) =>
  new Promise(resolve => {
    worker.listener({
      data: {type: MEDIA_MESSAGE, ref, range},
      ports: [{postMessage: resolve}],
    })
  })

describe("useServeMedia", () => {
  afterEach(() => {
    delete navigator.serviceWorker
  })

  it("answers with the bytes a range asks for", async () => {
    const {holster} = createTestHolster()
    const data = new Uint8Array(100).map((_, i) => i)
    await holster.get("media").next("one").put({blob: data})
    const media = await holster.get("media").next("one")
    const ref = media.blob["#"].slice(1)

    const worker = fakeWorker()
    const {unmount} = renderHook(() => useServeMedia(holster))

    expect(await request(worker, ref)).toEqual({
      start: 0,
      end: 100,
      partial: false,
      size: 100,
      bytes: data,
    })
    expect(await request(worker, ref, "bytes=10-19")).toEqual({
      start: 10,
      end: 20,
      partial: true,
      size: 100,
      bytes: data.subarray(10, 20),
    })
    expect(await request(worker, ref, "bytes=100-")).toEqual({
      size: 100,
      bytes: null,
    })
    unmount()
    expect(worker.listener).toBe(null)
  })

  it("answers null for media that isn't stored anywhere", async () => {
    const {holster} = createTestHolster()
    const worker = fakeWorker()
    renderHook(() => useServeMedia(holster))

    expect(await request(worker, "a".repeat(43))).toBe(null)
  })
})
