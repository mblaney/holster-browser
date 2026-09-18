import fs from "fs/promises"
import {afterAll} from "vitest"
import {Server} from "mock-socket"
import Holster from "@mblaney/holster/src/holster.js"
import {graph} from "@mblaney/holster/src/utils.js"

const testUsername = "testuser"
const testPassword = "testpassword"

// Each createTestUser call gets its own isolated mock-socket server/port
// and on-disk storage dir, so concurrently-running test files never share
// state. process.pid keeps concurrently-running files from picking the
// same port (vitest runs each file in its own forked process by default).
let nextPort = 0
const testDirs = []

afterAll(async () => {
  for (const dir of testDirs) {
    await fs.rm(dir, {recursive: true, force: true})
  }
})

// A fresh, unauthenticated holster instance - for tests that need to drive
// user.create()/user.auth() themselves (e.g. a signup flow), rather than
// starting from an already-logged-in user.
export function createTestHolster() {
  const port = 20000 + (process.pid % 500) * 100 + (nextPort++ % 100)
  const file = `holster-browser-test-${port}`
  testDirs.push(file)
  const wss = new Server(`ws://localhost:${port}`)
  const holster = Holster({wss, file})
  return {holster, port, dir: file}
}

export async function createTestUser() {
  const {holster, port, dir} = createTestHolster()
  const user = holster.user()

  await new Promise((resolve, reject) => {
    user.create(testUsername, testPassword, err => {
      if (err && !err.includes("already exists")) reject(new Error(err))
      else resolve()
    })
  })

  await new Promise((resolve, reject) => {
    user.auth(testUsername, testPassword, err => {
      if (err) reject(new Error(err))
      else resolve()
    })
  })

  return {holster, user, port, dir}
}

// Publishes data directly under a keypair's own soul via the wire API -
// mirrors what user.create() does internally for a real signup (see
// holster/src/user.js), without needing a second authenticated session
// just to write something discoverable under that pub's graph. A contact's
// public data is something you look up, not something you need to be
// logged in as.
export async function publishData(holster, pair, data) {
  const timestamp = Date.now()
  const sig = await holster.SEA.signTimestamp(timestamp, pair)
  const soul = "~" + pair.pub
  const graphData = graph(soul, data, sig, pair.pub, timestamp)
  await new Promise((resolve, reject) => {
    holster.wire.put(graphData, err =>
      err ? reject(new Error(err)) : resolve(),
    )
  })
}

export async function publishEpub(holster, pair) {
  await publishData(holster, pair, {pub: pair.pub, epub: pair.epub})
}
