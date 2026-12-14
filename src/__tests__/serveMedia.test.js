import {describe, it, expect, beforeAll, vi} from "vitest"
import {MEDIA_MESSAGE} from "../media.js"
import {serveMedia} from "../serveMedia.js"

const ref = "r".repeat(43)

describe("serveMedia", () => {
  let fetchListener = null
  // What the page answers, set by each test, and the messages it was sent.
  let answer = null
  const sent = []

  beforeAll(() => {
    vi.spyOn(self, "addEventListener").mockImplementation((type, listener) => {
      if (type === "fetch") fetchListener = listener
    })
    const client = {
      postMessage: (message, [port]) => {
        sent.push(message)
        port.postMessage(answer)
      },
    }
    self.clients = {
      get: async id => (id === "page" ? client : undefined),
      matchAll: async () => [client],
    }
    serveMedia()
  })

  // Sends the worker a fetch, and resolves with its response, or undefined
  // when it leaves the request alone.
  const request = (path, headers = {}, clientId = "page") => {
    let response
    fetchListener({
      request: new Request(self.location.origin + path, {headers}),
      clientId,
      respondWith: promise => (response = promise),
    })
    return response
  }

  it("leaves other requests alone", () => {
    expect(request("/index.html")).toBe(undefined)
  })

  it("serves the whole file without a range", async () => {
    answer = {
      start: 0,
      end: 3,
      partial: false,
      size: 3,
      bytes: new Uint8Array([1, 2, 3]),
    }
    const response = await request(`/media/${ref}`)
    expect(sent.at(-1)).toEqual({type: MEDIA_MESSAGE, ref, range: null})
    expect(response.status).toBe(200)
    expect(response.headers.get("Accept-Ranges")).toBe("bytes")
    expect(response.headers.get("Content-Length")).toBe("3")
    expect(response.headers.get("ETag")).toBe(`"${ref}"`)
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    )
  })

  it("serves a range as partial content", async () => {
    answer = {
      start: 0,
      end: 2,
      partial: true,
      size: 100,
      bytes: new Uint8Array([1, 2]),
    }
    // Safari checks ranges work with the first two bytes.
    const response = await request(`/media/${ref}`, {Range: "bytes=0-1"})
    expect(sent.at(-1).range).toBe("bytes=0-1")
    expect(response.status).toBe(206)
    expect(response.headers.get("Content-Range")).toBe("bytes 0-1/100")
    expect(response.headers.get("Content-Length")).toBe("2")
  })

  it("asks any open page for a navigation", async () => {
    answer = {
      start: 0,
      end: 0,
      partial: false,
      size: 0,
      bytes: new Uint8Array(),
    }
    const response = await request(`/media/${ref}`, {}, "")
    expect(response.status).toBe(200)
  })

  it("says when a range is past the end", async () => {
    answer = {size: 100, bytes: null}
    const response = await request(`/media/${ref}`, {Range: "bytes=200-"})
    expect(response.status).toBe(416)
    expect(response.headers.get("Content-Range")).toBe("bytes */100")
  })

  it("is not found when the page can't get it, or the address is wrong", async () => {
    answer = null
    expect((await request(`/media/${ref}`)).status).toBe(404)
    const count = sent.length
    expect((await request("/media/short")).status).toBe(404)
    expect(sent.length).toBe(count)
  })
})
