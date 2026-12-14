import {useEffect} from "react"
import {MEDIA_MESSAGE, mediaRange} from "../media.js"

// Answers the service worker's requests for media, since the page knows where
// holster keeps it. Reading fetches any of it that isn't stored here yet.
async function answer(holster, ref, header) {
  const node = await holster.get("&" + ref)
  if (typeof node?.size !== "number") return null

  const range = mediaRange(header, node.size)
  if (!range) return {size: node.size, bytes: null}

  const bytes = await holster.get("&" + ref).read(range.start, range.end)
  if (!bytes) return null

  return {...range, size: node.size, bytes}
}

// Call once in the app, with serveMedia in its service worker, so media at
// the addresses mediaUrl gives can be loaded.
export function useServeMedia(holster) {
  useEffect(() => {
    const worker = navigator.serviceWorker
    if (!worker) return

    const listener = async event => {
      if (event.data?.type !== MEDIA_MESSAGE) return

      const {ref, range} = event.data
      const reply = await answer(holster, ref, range).catch(err => {
        console.log("error serving media:", err)
        return null
      })
      event.ports[0].postMessage(reply)
    }
    worker.addEventListener("message", listener)
    worker.startMessages()
    return () => worker.removeEventListener("message", listener)
  }, [holster])
}
