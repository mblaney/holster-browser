import {describe, it, expect, vi} from "vitest"
import {render, screen, waitFor, act} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {createTestUser} from "../../__tests__/setup.js"
import LoginCodes from "../LoginCodes.jsx"

// The host and the logged-in user are the same real account here - the
// component addresses "the host's own epub/shared data" via [host, key],
// which resolves correctly whether or not host is your own pub. Using one
// account for both avoids needing a second, separately-keyed identity just
// to exercise the ECDH secret computation.
async function shareCode(user, code, key, value) {
  const secret = await user.SEA.secret({epub: user.is.epub}, user.is)
  const enc = value === null ? null : await user.SEA.encrypt(value, secret)
  await new Promise(resolve => {
    user
      .get([user.is.pub, "shared"])
      .next("login_codes")
      .next(code)
      .put({[key]: enc}, resolve)
  })
}

describe("LoginCodes Component", () => {
  it("renders nothing when there are no shared codes", async () => {
    const {user} = await createTestUser()
    const {container} = render(
      <LoginCodes user={user} host={user.is.pub} code="my-code" />,
    )
    expect(container.firstChild).toBeNull()
  })

  it("renders nothing when host or code is missing", async () => {
    const {user} = await createTestUser()
    const {container} = render(<LoginCodes user={user} host={user.is.pub} />)
    expect(container.firstChild).toBeNull()
  })

  it("shows a pre-existing shared login code, decrypted", async () => {
    const {user} = await createTestUser()
    await shareCode(user, "my-code", "codeA", "ABC123")

    const {container} = render(
      <LoginCodes user={user} host={user.is.pub} code="my-code" />,
    )

    await waitFor(() => {
      expect(screen.getByDisplayValue("ABC123")).toBeTruthy()
    })
    expect(container.textContent).toContain("You have")
    expect(container.textContent).toContain("1")
    expect(container.textContent).not.toContain("login codes")
  })

  it("shows the plural count for more than one code", async () => {
    const {user} = await createTestUser()
    await shareCode(user, "my-code", "codeA", "ABC123")
    await shareCode(user, "my-code", "codeB", "DEF456")

    const {container} = render(
      <LoginCodes user={user} host={user.is.pub} code="my-code" />,
    )

    await waitFor(() => {
      expect(screen.getByDisplayValue("ABC123")).toBeTruthy()
      expect(screen.getByDisplayValue("DEF456")).toBeTruthy()
    })
    expect(container.textContent).toContain("login codes you can share")
  })

  it("live-updates when a new code is shared after mount", async () => {
    const {user} = await createTestUser()
    await shareCode(user, "my-code", "codeA", "ABC123")

    render(<LoginCodes user={user} host={user.is.pub} code="my-code" />)
    await waitFor(() => {
      expect(screen.getByDisplayValue("ABC123")).toBeTruthy()
    })

    await shareCode(user, "my-code", "codeB", "DEF456")

    await waitFor(() => {
      expect(screen.getByDisplayValue("DEF456")).toBeTruthy()
    })
  })

  it("removes a code from the list once it's revoked", async () => {
    const {user} = await createTestUser()
    await shareCode(user, "my-code", "codeA", "ABC123")

    render(<LoginCodes user={user} host={user.is.pub} code="my-code" />)
    await waitFor(() => {
      expect(screen.getByDisplayValue("ABC123")).toBeTruthy()
    })

    await shareCode(user, "my-code", "codeA", null)

    await waitFor(() => {
      expect(screen.queryByDisplayValue("ABC123")).toBeNull()
    })
  })

  it("selects the code's text when its copy button is clicked", async () => {
    const {user} = await createTestUser()
    await shareCode(user, "my-code", "codeA", "ABC123")
    const selectSpy = vi.spyOn(HTMLInputElement.prototype, "select")

    render(<LoginCodes user={user} host={user.is.pub} code="my-code" />)
    await waitFor(() => {
      expect(screen.getByDisplayValue("ABC123")).toBeTruthy()
    })

    await act(async () => {
      await userEvent.click(screen.getByLabelText("copy login code"))
    })
    expect(selectSpy).toHaveBeenCalled()

    selectSpy.mockRestore()
  })
})
