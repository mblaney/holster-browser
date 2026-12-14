// Media stored with holster is served by the app's service worker at
// /media/<ref>, so img, audio and video elements can load it, stream it and
// seek in it. See serveMedia.js and useServeMedia.js.
export const MEDIA_PATH = "/media/"
export const MEDIA_MESSAGE = "holster-media"

// The most a range gets at once, so media streams as it plays and a large
// range isn't read into memory. A shorter answer is valid, and the client
// asks for the rest.
const MAX_RANGE = 1024 * 1024

// Returns the address of the media a rel refers to, or null when it isn't a
// rel to stored media.
export function mediaUrl(rel) {
  const soul = rel?.["#"]
  if (typeof soul !== "string" || soul[0] !== "&") return null

  return MEDIA_PATH + soul.slice(1)
}

// Returns the bytes a Range header asks for, as {start, end, partial} with
// end excluded and at most MAX_RANGE long, or null when the range is past the
// end. A missing or invalid header, or more than one range, gives the whole
// file.
export function mediaRange(header, size) {
  const whole = {start: 0, end: size, partial: false}
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "")
  if (!match || (match[1] === "" && match[2] === "")) return whole

  // A suffix range, the last bytes of the file.
  if (match[1] === "") {
    const length = Number(match[2])
    if (length === 0) return null

    const start = Math.max(size - length, 0)
    return {start, end: Math.min(start + MAX_RANGE, size), partial: true}
  }

  const start = Number(match[1])
  if (match[2] !== "" && Number(match[2]) < start) return whole
  if (start >= size) return null

  const last = match[2] === "" ? size : Number(match[2]) + 1
  return {start, end: Math.min(last, start + MAX_RANGE, size), partial: true}
}
