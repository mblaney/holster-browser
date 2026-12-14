import {MEDIA_MESSAGE, MEDIA_PATH} from "./media.js"

// A page that hasn't answered by now isn't going to.
const TIMEOUT = 60000

// Asks the page that made the request for media, or any open page when it
// was a navigation, and resolves with its answer, or undefined when there's
// no page to ask or it doesn't answer in time.
async function ask(clientId, message) {
  const client =
    (clientId && (await self.clients.get(clientId))) ||
    (await self.clients.matchAll({type: "window"}))[0]
  if (!client) return undefined

  const channel = new MessageChannel()
  return new Promise(resolve => {
    const timer = setTimeout(resolve, TIMEOUT)
    channel.port1.onmessage = event => {
      clearTimeout(timer)
      resolve(event.data)
    }
    client.postMessage(message, [channel.port2])
  })
}

async function respond(event, ref) {
  // A ref is a SHA-256 hash in base64url.
  if (!/^[\w-]{43}$/.test(ref)) return new Response(null, {status: 404})

  const reply = await ask(event.clientId, {
    type: MEDIA_MESSAGE,
    ref,
    range: event.request.headers.get("range"),
  })
  if (reply === undefined) return new Response(null, {status: 503})
  if (reply === null) return new Response(null, {status: 404})

  const {size, start, end, partial, bytes} = reply
  if (!bytes) {
    return new Response(null, {
      status: 416,
      headers: {"Content-Range": `bytes */${size}`},
    })
  }

  const headers = {
    "Accept-Ranges": "bytes",
    "Content-Length": String(bytes.length),
    ETag: `"${ref}"`,
  }
  if (!partial) return new Response(bytes, {status: 200, headers})

  headers["Content-Range"] = `bytes ${start}-${end - 1}/${size}`
  return new Response(bytes, {status: 206, headers})
}

// Call once in the app's service worker, before any other fetch handlers, to
// serve media at the addresses mediaUrl gives. The page answers with
// useServeMedia.
export function serveMedia() {
  self.addEventListener("fetch", event => {
    const url = new URL(event.request.url)
    if (url.origin !== self.location.origin) return
    if (!url.pathname.startsWith(MEDIA_PATH)) return

    event.respondWith(respond(event, url.pathname.slice(MEDIA_PATH.length)))
  })
}
