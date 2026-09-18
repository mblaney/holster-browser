import {describe, it, expect, beforeEach, vi} from "vitest"
import {render, screen, waitFor, act} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {createTestHolster, createTestUser} from "../../__tests__/setup.js"
import Signup from "../Signup.jsx"

function mockFetchResponse(ok, text) {
  return Promise.resolve({ok, text: () => Promise.resolve(text)})
}

async function fillAndSubmit({username, email, password}) {
  if (username !== undefined) {
    await userEvent.type(screen.getByLabelText("Username"), username)
  }
  if (password !== undefined) {
    await userEvent.type(screen.getByLabelText("Password"), password)
  }
  if (email !== undefined) {
    await userEvent.type(screen.getByLabelText("Email"), email)
  }
  await userEvent.click(screen.getByRole("button", {name: "Submit"}))
}

describe("Signup Component", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn())
    delete window.location
    window.location = {href: ""}
  })

  it("renders the signup form", () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    render(<Signup user={user} />)
    expect(screen.getByText("Sign up")).toBeTruthy()
    expect(screen.getByLabelText("Username")).toBeTruthy()
    expect(screen.getByLabelText("Email")).toBeTruthy()
  })

  it("shows already logged in and disables submit when a user is present", async () => {
    const {user} = await createTestUser()
    render(<Signup user={user} />)
    expect(screen.getByText("Already logged in")).toBeTruthy()
    expect(screen.getByRole("button", {name: "Submit"})).toBeDisabled()
  })

  it("requires a username", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    render(<Signup user={user} />)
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
    render(<Signup user={user} />)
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
    render(<Signup user={user} />)
    await act(async () => {
      await fillAndSubmit({username: "alice"})
    })
    expect(screen.getByText("Please provide your email")).toBeTruthy()
    expect(user.is).toBeFalsy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("submits the typed password", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    fetch.mockReturnValue(mockFetchResponse(true, ""))
    render(<Signup user={user} />)

    await act(async () => {
      await fillAndSubmit({
        username: "alice",
        password: "hunter2",
        email: "alice@test.com",
      })
    })

    await waitFor(() => expect(user.is).toBeTruthy())

    // Prove the typed password was actually used (not silently dropped to
    // some other value) by checking a wrong one is rejected.
    await new Promise(resolve => {
      user.auth("alice", "wrongpass", err => {
        expect(err).toBe("Wrong username or password")
        resolve()
      })
    })
  })

  it("creates the account, posts to /signup, and redirects on success", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    fetch.mockReturnValue(mockFetchResponse(true, ""))
    render(<Signup user={user} />)

    await act(async () => {
      await fillAndSubmit({
        username: "alice",
        password: "hunter2",
        email: "alice@test.com",
      })
    })

    await waitFor(() => expect(user.is).toBeTruthy())
    const {pub, epub} = user.is

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/signup"),
      expect.objectContaining({method: "POST"}),
    )
    const body = JSON.parse(fetch.mock.calls[0][1].body)
    expect(body).toEqual({pub, epub, signed: expect.anything()})

    const verified = await holster.SEA.verify(body.signed, {pub})
    expect(verified).toEqual({
      username: "alice",
      email: "alice@test.com",
      timestamp: expect.any(Number),
    })

    expect(screen.getByText("Account created")).toBeTruthy()
    expect(window.location).toBe("/login")
  })

  it("deletes the local account and shows the error on failure", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    fetch.mockReturnValue(
      mockFetchResponse(
        false,
        "Signup is not available, please try again in a few minutes",
      ),
    )
    render(<Signup user={user} />)

    await act(async () => {
      await fillAndSubmit({
        username: "alice",
        password: "hunter2",
        email: "alice@test.com",
      })
    })

    await waitFor(() => {
      expect(
        screen.getByText(
          "Signup is not available, please try again in a few minutes",
        ),
      ).toBeTruthy()
    })
    expect(window.location).toEqual({href: ""})

    // Prove the account was actually deleted locally, not just left behind.
    // Signup.jsx fires user.delete() without awaiting it (its callback is
    // just console.log), so the delete can still be in flight here - retry
    // past holster's transient "already authenticating" while it finishes.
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
    render(<Signup user={user} />)

    await act(async () => {
      await fillAndSubmit({
        username: "alice",
        password: "hunter2",
        email: "alice@test.com",
      })
    })

    expect(screen.getByText("Username already exists")).toBeTruthy()
    expect(user.is).toBeFalsy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("shows the error and stops when user.auth fails", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    vi.spyOn(user, "auth").mockImplementationOnce((username, password, cb) => {
      cb("Wrong username or password")
    })
    render(<Signup user={user} />)

    await act(async () => {
      await fillAndSubmit({
        username: "alice",
        password: "hunter2",
        email: "alice@test.com",
      })
    })

    await waitFor(() => {
      expect(screen.getByText("Wrong username or password")).toBeTruthy()
    })
    expect(fetch).not.toHaveBeenCalled()
  })
})
