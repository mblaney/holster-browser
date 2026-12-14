import {describe, it, expect} from "vitest"
import {mediaRange, mediaUrl} from "../media.js"

describe("mediaUrl", () => {
  it("gives the address of stored media from its rel", () => {
    expect(mediaUrl({"#": "&abc"})).toBe("/media/abc")
  })

  it("is null for anything else", () => {
    expect(mediaUrl({"#": "node"})).toBe(null)
    expect(mediaUrl(null)).toBe(null)
    expect(mediaUrl("&abc")).toBe(null)
  })
})

describe("mediaRange", () => {
  const MB = 1024 * 1024

  it("gives the whole file without a range, or with one it can't use", () => {
    const whole = {start: 0, end: 100, partial: false}
    expect(mediaRange(null, 100)).toEqual(whole)
    expect(mediaRange("bytes=-", 100)).toEqual(whole)
    expect(mediaRange("bytes=0-1,5-9", 100)).toEqual(whole)
    expect(mediaRange("items=0-1", 100)).toEqual(whole)
    expect(mediaRange("bytes=9-5", 100)).toEqual(whole)
  })

  it("gives a closed range, stopping at the end", () => {
    expect(mediaRange("bytes=0-1", 100)).toEqual({
      start: 0,
      end: 2,
      partial: true,
    })
    expect(mediaRange("bytes=90-200", 100)).toEqual({
      start: 90,
      end: 100,
      partial: true,
    })
  })

  it("limits explicit and suffix ranges too", () => {
    expect(mediaRange(`bytes=0-${10 * MB - 1}`, 10 * MB)).toEqual({
      start: 0,
      end: MB,
      partial: true,
    })
    expect(mediaRange(`bytes=-${3 * MB}`, 10 * MB)).toEqual({
      start: 7 * MB,
      end: 8 * MB,
      partial: true,
    })
  })

  it("limits an open range so media streams", () => {
    expect(mediaRange("bytes=0-", 10 * MB)).toEqual({
      start: 0,
      end: MB,
      partial: true,
    })
    expect(mediaRange("bytes=50-", 100)).toEqual({
      start: 50,
      end: 100,
      partial: true,
    })
  })

  it("gives the last bytes for a suffix range", () => {
    expect(mediaRange("bytes=-10", 100)).toEqual({
      start: 90,
      end: 100,
      partial: true,
    })
    expect(mediaRange("bytes=-500", 100)).toEqual({
      start: 0,
      end: 100,
      partial: true,
    })
  })

  it("is null for a range past the end", () => {
    expect(mediaRange("bytes=100-", 100)).toBe(null)
    expect(mediaRange("bytes=-0", 100)).toBe(null)
  })
})
