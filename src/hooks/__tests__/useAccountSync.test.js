import {describe, it, expect} from "vitest"
import {renderHook, waitFor} from "@testing-library/react"
import {createTestUser, publishEpub} from "../../__tests__/setup.js"
import {useAccountSync} from "../useAccountSync.js"

describe("useAccountSync", () => {
  it("re-shares data with a contact under their new secret after a key migration", async () => {
    const {holster, user} = await createTestUser()
    const host = user.is.pub
    const code = "my-code"
    const contactCode = "alice-code"

    // A contact's key material is public data you look up, not something
    // you need to be logged in as - useAccountSync looks up each pub's
    // own epub via the graph (user.get([pub, "epub"])), so this publishes
    // it the same way a real signup would (see publishEpub/user.create).
    const oldAccount = await holster.SEA.pair()
    const newAccount = await holster.SEA.pair()
    await publishEpub(holster, oldAccount)
    await publishEpub(holster, newAccount)

    // The host's own record of this contact's account, already migrated to
    // the new key.
    await new Promise(resolve => {
      user
        .get([host, "accounts"])
        .next(contactCode)
        .put({pub: newAccount.pub}, resolve)
    })

    // This user's own previously-recorded (now stale) copy of the contact.
    await new Promise(resolve => {
      user
        .get("public")
        .next("contacts")
        .next(contactCode)
        .put({pub: oldAccount.pub}, resolve)
    })

    // Something previously shared with the contact, encrypted for their old
    // key.
    const oldSecret = await holster.SEA.secret(oldAccount, user.is)
    const oldEnc = await holster.SEA.encrypt("secret data", oldSecret)
    await new Promise(resolve => {
      user.get("shared").next(contactCode).put({someKey: oldEnc}, resolve)
    })

    renderHook(() => useAccountSync(holster, user, host, code))

    const newSecret = await holster.SEA.secret(newAccount, user.is)

    await waitFor(async () => {
      const shared = await new Promise(resolve => {
        user.get("shared").next(contactCode, resolve)
      })
      expect(shared?.someKey).toBeTruthy()
      expect(await holster.SEA.decrypt(shared.someKey, newSecret)).toBe(
        "secret data",
      )
    })

    const shared = await new Promise(resolve => {
      user.get("shared").next(contactCode, resolve)
    })
    expect(await holster.SEA.decrypt(shared.someKey, oldSecret)).toBe(null)
  })
})
