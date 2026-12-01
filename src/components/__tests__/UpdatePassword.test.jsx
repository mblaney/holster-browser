import {describe, it, expect, beforeEach, vi} from "vitest"
import {render, screen, waitFor, act} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {createTestHolster, publishData} from "../../__tests__/setup.js"
import UpdatePassword from "../UpdatePassword.jsx"

function mockFetchResponse(ok, text) {
  return Promise.resolve({ok, text: () => Promise.resolve(text)})
}

async function fillAndSubmit({username, newPassword, repeatPassword}) {
  if (username !== undefined) {
    const input = screen.getByLabelText("Username")
    await userEvent.clear(input)
    if (username) await userEvent.type(input, username)
  }
  if (newPassword !== undefined) {
    await userEvent.type(screen.getByLabelText("New Password"), newPassword)
  }
  if (repeatPassword !== undefined) {
    await userEvent.type(
      screen.getByLabelText("Repeat Password"),
      repeatPassword,
    )
  }
  await userEvent.click(screen.getByRole("button", {name: "Submit"}))
}

describe("UpdatePassword Component", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn())
    delete window.location
    window.location = {href: ""}
  })

  it("renders the update form, pre-filled from the current prop", () => {
    const {holster} = createTestHolster()
    render(<UpdatePassword user={holster.user()} current="alice" />)
    expect(screen.getByText("Update Password")).toBeTruthy()
    expect(screen.getByLabelText("Username").value).toBe("alice")
  })

  it("shows already logged in and disables submit when loggedIn is true", () => {
    const {holster} = createTestHolster()
    render(<UpdatePassword user={holster.user()} loggedIn={true} />)
    expect(screen.getByText("Already logged in")).toBeTruthy()
    expect(screen.getByRole("button", {name: "Submit"})).toBeDisabled()
  })

  it("requires a username", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    render(<UpdatePassword user={user} />)
    await act(async () => {
      await fillAndSubmit({
        username: "",
        newPassword: "newpass1",
        repeatPassword: "newpass1",
      })
    })
    expect(screen.getByText("Please choose a username")).toBeTruthy()
    expect(user.is).toBeFalsy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("requires the passwords to match", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    render(<UpdatePassword user={user} current="alice" />)
    await act(async () => {
      await fillAndSubmit({newPassword: "newpass1", repeatPassword: "other"})
    })
    expect(screen.getByText("Passwords do not match")).toBeTruthy()
    expect(user.is).toBeFalsy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("updates the password, posts the details, copies previous public data, and redirects", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    const oldAccount = await holster.SEA.pair()
    await publishData(holster, oldAccount, {
      public: {favoriteColor: "blue"},
    })
    fetch.mockReturnValue(mockFetchResponse(true, oldAccount.pub))
    render(<UpdatePassword user={user} current="alice" code="c1" reset="r1" />)

    await act(async () => {
      await fillAndSubmit({newPassword: "newpass1", repeatPassword: "newpass1"})
    })

    await waitFor(() => expect(user.is).toBeTruthy())
    const {pub, epub} = user.is
    expect(user.is.username).toBe("alice")

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/update-password"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          code: "c1",
          reset: "r1",
          pub,
          epub,
          username: "alice",
          name: "alice",
        }),
      }),
    )

    await waitFor(async () => {
      const publicData = await user.get("public")
      expect(publicData?.favoriteColor).toBe("blue")
    })

    expect(screen.getByText("Password updated")).toBeTruthy()
    await waitFor(() => expect(window.location).toBe("/login"), {
      timeout: 3000,
    })
  })

  it("copies the nodes listed in migrate", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    const oldAccount = await holster.SEA.pair()
    await publishData(holster, oldAccount, {
      public: {favoriteColor: "green"},
      projects: {p1: {updated: 1}},
    })
    fetch.mockReturnValue(mockFetchResponse(true, oldAccount.pub))
    render(
      <UpdatePassword
        user={user}
        current="bob"
        code="c2"
        reset="r2"
        migrate={["public", "projects"]}
      />,
    )

    await act(async () => {
      await fillAndSubmit({newPassword: "newpass2", repeatPassword: "newpass2"})
    })

    await waitFor(() => expect(user.is).toBeTruthy())
    await waitFor(async () => {
      expect((await user.get("public"))?.favoriteColor).toBe("green")
      expect((await user.get("projects"))?.p1?.updated).toBe(1)
    })
  })

  it("retries with an incremented username suffix when it already exists, giving up after the ninth", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    await new Promise(resolve => {
      user.create("alice.9", "some-other-password", resolve)
    })
    fetch.mockReturnValue(mockFetchResponse(true, ""))
    render(<UpdatePassword user={user} current="alice.9" />)

    await act(async () => {
      await fillAndSubmit({newPassword: "newpass1", repeatPassword: "newpass1"})
    })

    expect(screen.getByText("Too many password resets")).toBeTruthy()
    expect(user.is).toBeFalsy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("shows the error and stops when user.create fails for another reason", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    render(<UpdatePassword user={user} current="alice" />)

    await act(async () => {
      // Leaving both password fields blank still satisfies the "must
      // match" check, but real holster rejects an empty password outright.
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })

    expect(screen.getByText("Please provide a password")).toBeTruthy()
    expect(user.is).toBeFalsy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("deletes the local account and shows the error when user.auth fails", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    vi.spyOn(user, "auth").mockImplementationOnce((username, password, cb) => {
      cb("Wrong username or password")
    })
    render(<UpdatePassword user={user} current="alice" />)

    await act(async () => {
      await fillAndSubmit({newPassword: "newpass1", repeatPassword: "newpass1"})
    })

    await waitFor(() => {
      expect(screen.getByText("Wrong username or password")).toBeTruthy()
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it("deletes the local account and shows the error when the update-password request fails", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    fetch.mockReturnValue(mockFetchResponse(false, "Update is not available"))
    render(<UpdatePassword user={user} current="alice" />)

    await act(async () => {
      await fillAndSubmit({newPassword: "newpass1", repeatPassword: "newpass1"})
    })

    await waitFor(() => {
      expect(screen.getByText("Update is not available")).toBeTruthy()
    })

    // Prove the account was actually deleted locally, not just left behind.
    // user.delete() is fired without being awaited, so retry past holster's
    // transient "already authenticating" state while it finishes.
    await waitFor(async () => {
      const err = await new Promise(resolve => {
        user.auth("alice", "newpass1", resolve)
      })
      expect(err).toBe("Wrong username or password")
    })
  })
})
