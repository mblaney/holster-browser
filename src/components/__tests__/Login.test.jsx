import {describe, it, expect, beforeEach, vi} from "vitest"
import {render, screen, waitFor, act} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {createTestHolster} from "../../__tests__/setup.js"
import Login from "../Login.jsx"

// The host and the account being logged into are the same real account here
// - Login addresses "the host's own map/accounts data" via [host, key],
// which resolves correctly whether or not host is your own pub. Using one
// account for both avoids needing a second, separately-keyed identity.
async function createHostedAccount({
  username = "alice",
  password = "hunter2",
  accountCode = "acc1",
  accountName = "Alice",
} = {}) {
  const {holster} = createTestHolster()
  const user = holster.user()
  await new Promise(resolve => user.create(username, password, resolve))
  await new Promise(resolve => user.auth(username, password, resolve))
  const host = user.is.pub

  await new Promise(resolve => {
    user
      .get([host, "map"])
      .next("account:" + host)
      .put(accountCode, resolve)
  })
  await new Promise(resolve => {
    user
      .get([host, "accounts"])
      .next(accountCode)
      .put({pub: host, name: accountName}, resolve)
  })

  user.leave()
  return {holster, user, host, username, password, accountCode, accountName}
}

async function fillAndSubmit({username, password}) {
  if (username !== undefined) {
    await userEvent.type(screen.getByLabelText("Username"), username)
  }
  if (password !== undefined) {
    await userEvent.type(screen.getByLabelText("Password"), password)
  }
  await userEvent.click(screen.getByRole("button", {name: "Submit"}))
}

describe("Login Component", () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    delete window.location
    window.location = {href: "", reload: vi.fn()}
    window.indexedDB = {deleteDatabase: vi.fn()}
  })

  it("renders the login form", () => {
    const {holster} = createTestHolster()
    render(<Login user={holster.user()} host="some-host" />)
    expect(screen.getByText("Login")).toBeTruthy()
    expect(screen.getByLabelText("Username")).toBeTruthy()
    expect(screen.getByLabelText("Password")).toBeTruthy()
  })

  it("shows already logged in and disables submit when a user is present", async () => {
    const {user, host} = await createHostedAccount()
    // Re-auth to get a real, populated user.is - leave() nulled it above.
    await new Promise(resolve => user.auth("alice", "hunter2", resolve))
    render(<Login user={user} host={host} />)
    expect(screen.getByText("Already logged in")).toBeTruthy()
    expect(screen.getByRole("button", {name: "Submit"})).toBeDisabled()
  })

  it("shows Host not available and reloads when host is missing", async () => {
    const {holster} = createTestHolster()
    localStorage.setItem("host", "something")
    render(<Login user={holster.user()} host={null} />)

    await act(async () => {
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })

    expect(screen.getByText("Host not available")).toBeTruthy()
    expect(localStorage.getItem("host")).toBeNull()
    await waitFor(() => expect(window.location.reload).toHaveBeenCalled(), {
      timeout: 1500,
    })
  })

  it("logs in, verifies the account, and redirects home", async () => {
    const {user, host, username, password, accountCode, accountName} =
      await createHostedAccount()
    render(<Login user={user} host={host} />)

    await act(async () => {
      await fillAndSubmit({username, password})
    })

    await waitFor(() => expect(window.location).toBe("/"))

    expect(sessionStorage.getItem("code")).toBe(accountCode)
    expect(sessionStorage.getItem("name")).toBe(accountName)
    // "Stay logged in" wasn't checked, so nothing should be persisted to
    // localStorage - only the in-memory/session copy.
    expect(localStorage.getItem("code")).toBeNull()
    expect(localStorage.getItem("name")).toBeNull()
  })

  it("also persists to localStorage when Stay logged in is checked", async () => {
    const {user, host, username, password, accountCode, accountName} =
      await createHostedAccount()
    render(<Login user={user} host={host} />)

    await act(async () => {
      await userEvent.click(screen.getByLabelText("Stay logged in"))
      await fillAndSubmit({username, password})
    })

    await waitFor(() => expect(window.location).toBe("/"))

    expect(localStorage.getItem("code")).toBe(accountCode)
    expect(localStorage.getItem("name")).toBe(accountName)
  })

  it("gives up with Wrong username or password after exhausting username variants", async () => {
    const {holster} = createTestHolster()
    render(<Login user={holster.user()} host="some-host" />)

    // A real auth attempt against a nonexistent username takes ~1s here.
    // Starting from a ".8" suffix reaches the give-up branch (increment
    // hits 10) after one real retry instead of ten.
    await act(async () => {
      await fillAndSubmit({username: "nobody.8", password: "whatever"})
    })

    await waitFor(
      () => {
        expect(screen.getByText("Wrong username or password")).toBeTruthy()
      },
      {timeout: 4000},
    )
    expect(screen.getByRole("button", {name: "Submit"})).not.toBeDisabled()
  })

  it("rejects a login whose account record no longer matches the current pub", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    // Named "alice.8" so the mismatch's retry (see below) only needs one
    // real extra attempt ("alice.9") to reach the give-up branch, instead
    // of working through every suffix from "alice.1".
    await new Promise(resolve => user.create("alice.8", "hunter2", resolve))
    await new Promise(resolve => user.auth("alice.8", "hunter2", resolve))
    const host = user.is.pub
    const stalePub = "some-other-pub.some-other-epub"

    await new Promise(resolve => {
      user
        .get([host, "map"])
        .next("account:" + host)
        .put("acc1", resolve)
    })
    await new Promise(resolve => {
      user
        .get([host, "accounts"])
        .next("acc1")
        .put({pub: stalePub, name: "Alice"}, resolve)
    })
    user.leave()

    render(<Login user={user} host={host} />)
    await act(async () => {
      await fillAndSubmit({username: "alice.8", password: "hunter2"})
    })

    // The mismatch reuses the "Wrong username or password" message, which
    // also triggers the same username-variant retry as a wrong password.
    await waitFor(
      () => {
        expect(screen.getByText("Wrong username or password")).toBeTruthy()
      },
      {timeout: 4000},
    )
    expect(sessionStorage.getItem("code")).toBeNull()
  })

  it("reports account not found, cleans up local storage, and logs out when there's no matching account", async () => {
    const {holster} = createTestHolster()
    const user = holster.user()
    await new Promise(resolve => user.create("alice", "hunter2", resolve))
    // No map/accounts data seeded for this (fake) host at all.

    localStorage.setItem("host", "something")
    render(<Login user={user} host="some-host" />)

    await act(async () => {
      await fillAndSubmit({username: "alice", password: "hunter2"})
    })

    await waitFor(() => {
      expect(
        screen.getByText("Account not found. Please try logging in again"),
      ).toBeTruthy()
    })

    expect(window.indexedDB.deleteDatabase).toHaveBeenCalledWith("radata")
    expect(localStorage.getItem("host")).toBeNull()
    expect(user.is).toBeFalsy()
    await waitFor(() => expect(window.location.reload).toHaveBeenCalled(), {
      timeout: 2500,
    })
  })
})
