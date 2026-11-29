import {describe, it, expect} from "vitest"
import {renderHook, waitFor} from "@testing-library/react"
import {createTestUser} from "../../__tests__/setup.js"
import {useDataKey} from "../useDataKey.js"

describe("useDataKey", () => {
  it("returns the shared data key in a form SEA can use", async () => {
    // The test user is its own host here, so the shared secret is between
    // the user's keys and themselves.
    const {holster, user} = await createTestUser()
    const host = user.is.pub
    const code = "my-code"

    const secret = await holster.SEA.secret(user.is, user.is)
    const enc = await holster.SEA.encrypt("the-data-key", secret)
    await user.get("shared").next("data_key").next(code).put(enc)

    const {result} = renderHook(() => useDataKey(holster, user, host, code))
    await waitFor(() => expect(result.current).toEqual({epriv: "the-data-key"}))

    const dataKey = result.current
    const data = await holster.SEA.encrypt({url: "https://a.example"}, dataKey)
    expect(await holster.SEA.decrypt(data, dataKey)).toEqual({
      url: "https://a.example",
    })
  })

  it("updates when the host re-shares the key", async () => {
    const {holster, user} = await createTestUser()
    const host = user.is.pub
    const code = "my-code"

    const secret = await holster.SEA.secret(user.is, user.is)
    const first = await holster.SEA.encrypt("first-key", secret)
    await user.get("shared").next("data_key").next(code).put(first)

    const {result} = renderHook(() => useDataKey(holster, user, host, code))
    await waitFor(() => expect(result.current).toEqual({epriv: "first-key"}))

    const second = await holster.SEA.encrypt("second-key", secret)
    await user.get("shared").next("data_key").next(code).put(second)
    await waitFor(() => expect(result.current).toEqual({epriv: "second-key"}))
  })
})
