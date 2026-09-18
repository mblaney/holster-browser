import {describe, it, expect, beforeEach, vi} from "vitest"
import {render, screen, waitFor, act} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {createTestHolster} from "../../__tests__/setup.js"
import Register from "../Register.jsx"

function mockFetchResponse(ok, text) {
  return Promise.resolve({ok, text: () => Promise.resolve(text)})
}

async function fillAndSubmit({username, password, email, code}) {
  if (username !== undefined) {
    await userEvent.type(screen.getByLabelText("Username"), username)
  }
  if (password !== undefined) {
    await userEvent.type(screen.getByLabelText("Password"), password)
  }
  if (email !== undefined) {
    await userEvent.type(screen.getByLabelText("Email"), email)
  }
  if (code !== undefined) {
    await userEvent.type(screen.getByLabelText("Login code"), code)
  }
  await userEvent.click(screen.getByRole("button", {name: "Submit"}))
}

describe("Register Component", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn())
    delete window.location
    window.location = {href: ""}
  })

  it("renders the register form", () => {
    const {holster} = createTestHolster()
    render(<Register user={holster.user()} />)
    expect(screen.getByText("Register")).toBeTruthy()
    expect(screen.getByLabelText("Username")).toBeTruthy()
    expect(screen.getByLabelText("Email")).toBeTruthy()
    expect(screen.getByLabelText("Login code")).toBeTruthy()
  })

  it("shows already logged in and disables submit when a user is present", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    await new Promise(resolve => {
      user.create("alice", "hunter2", () =>
        user.auth("alice", "hunter2", resolve),
      )
    })
    render(<Register user={user} />)
    expect(screen.getByText("Already logged in")).toBeTruthy()
    expect(screen.getByRole("button", {name: "Submit"})).toBeDisabled()
  })

  it("requires a username", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    render(<Register user={user} />)
    await act(async () => {
      await fillAndSubmit({email: "alice@test.com"})
    })
    expect(screen.getByText("Please choose a username")).toBeTruthy()
    expect(user.is).toBeFalsy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("rejects a username with invalid characters", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    render(<Register user={user} />)
    await act(async () => {
      await fillAndSubmit({username: "alice!", email: "alice@test.com"})
    })
    expect(
      screen.getByText(
        "Username must contain only numbers, letters and underscore",
      ),
    ).toBeTruthy()
    expect(user.is).toBeFalsy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("requires an email", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    render(<Register user={user} />)
    await act(async () => {
      await fillAndSubmit({username: "alice"})
    })
    expect(screen.getByText("Please provide your email")).toBeTruthy()
    expect(user.is).toBeFalsy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("checks the login code first, and stops without creating an account when it's rejected", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    fetch.mockReturnValue(mockFetchResponse(false, "Invalid login code"))
    render(<Register user={user} />)

    await act(async () => {
      await fillAndSubmit({
        username: "alice",
        password: "hunter2",
        email: "alice@test.com",
        code: "bad-code",
      })
    })

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/check-login-code"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({code: "bad-code"}),
      }),
    )
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(screen.getByText("Invalid login code")).toBeTruthy()
    expect(user.is).toBeFalsy()
  })

  it("creates the account, verifies the login code, and redirects on success", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    fetch
      .mockReturnValueOnce(mockFetchResponse(true, ""))
      .mockReturnValueOnce(mockFetchResponse(true, ""))
    render(<Register user={user} />)

    await act(async () => {
      await fillAndSubmit({
        username: "alice",
        password: "hunter2",
        email: "alice@test.com",
        code: "good-code",
      })
    })

    await waitFor(() => expect(user.is).toBeTruthy())
    const {pub, epub} = user.is

    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/check-login-code"),
      expect.objectContaining({body: JSON.stringify({code: "good-code"})}),
    )
    const secondCallBody = JSON.parse(fetch.mock.calls[1][1].body)
    expect(secondCallBody).toEqual({
      code: "good-code",
      pub,
      epub,
      signed: expect.anything(),
    })

    const verified = await holster.SEA.verify(secondCallBody.signed, {pub})
    expect(verified).toEqual({
      username: "alice",
      email: "alice@test.com",
      timestamp: expect.any(Number),
    })

    expect(screen.getByText("Account created")).toBeTruthy()
    expect(window.location).toBe("/login")
  })

  it("deletes the local account and shows the error when verification fails", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    fetch
      .mockReturnValueOnce(mockFetchResponse(true, ""))
      .mockReturnValueOnce(mockFetchResponse(false, "Login code already used"))
    render(<Register user={user} />)

    await act(async () => {
      await fillAndSubmit({
        username: "alice",
        password: "hunter2",
        email: "alice@test.com",
        code: "used-code",
      })
    })

    await waitFor(() => {
      expect(screen.getByText("Login code already used")).toBeTruthy()
    })
    expect(window.location).toEqual({href: ""})

    // Prove the account was actually deleted locally, not just left behind.
    await waitFor(async () => {
      const err = await new Promise(resolve => {
        user.auth("alice", "hunter2", resolve)
      })
      expect(err).toBe("Wrong username or password")
    })
  })

  it("shows the error and stops when user.create fails", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    await new Promise(resolve => {
      user.create("alice", "existing-password", resolve)
    })
    fetch.mockReturnValue(mockFetchResponse(true, ""))
    render(<Register user={user} />)

    await act(async () => {
      await fillAndSubmit({
        username: "alice",
        password: "hunter2",
        email: "alice@test.com",
        code: "good-code",
      })
    })

    await waitFor(() => {
      expect(screen.getByText("Username already exists")).toBeTruthy()
    })
    expect(user.is).toBeFalsy()
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
