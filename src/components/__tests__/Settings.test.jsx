import {describe, it, expect, beforeEach, vi} from "vitest"
import {render, screen, waitFor, act} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {createTestUser} from "../../__tests__/setup.js"
import Settings from "../Settings.jsx"

describe("Settings Component", () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    delete window.location
    window.location = {href: ""}
  })

  it("greets the user by the name stored in sessionStorage", async () => {
    sessionStorage.setItem("name", "Alice")
    const {user} = await createTestUser()
    render(<Settings user={user} mode="light" setMode={() => {}} />)
    expect(screen.getByText("Hello Alice")).toBeTruthy()
  })

  it("falls back to localStorage for the name", async () => {
    localStorage.setItem("name", "Bob")
    const {user} = await createTestUser()
    render(<Settings user={user} mode="light" setMode={() => {}} />)
    expect(screen.getByText("Hello Bob")).toBeTruthy()
  })

  it("shows account not found when no name is stored", async () => {
    const {user} = await createTestUser()
    render(<Settings user={user} mode="light" setMode={() => {}} />)
    expect(
      screen.getByText("Account not found. Please try logging in again."),
    ).toBeTruthy()
  })

  it("shows the app bar only when a user is logged in", async () => {
    const {user} = await createTestUser()
    const {rerender} = render(
      <Settings user={{is: null}} mode="light" setMode={() => {}} />,
    )
    expect(screen.queryByLabelText("search")).toBeNull()

    rerender(<Settings user={user} mode="light" setMode={() => {}} />)
    expect(screen.getByLabelText("search")).toBeTruthy()
  })

  it("shows the build date when given", async () => {
    const {user} = await createTestUser()
    render(
      <Settings
        user={user}
        mode="light"
        setMode={() => {}}
        buildDate="2026-01-01"
      />,
    )
    expect(screen.getByText("Build date: 2026-01-01")).toBeTruthy()
  })

  it("requires the current password", async () => {
    const {user} = await createTestUser()
    render(<Settings user={user} mode="light" setMode={() => {}} />)
    await act(async () => {
      await userEvent.type(screen.getByLabelText("New Password"), "newpass1")
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })
    expect(
      screen.getByText("Please provide your current password"),
    ).toBeTruthy()
  })

  it("requires a new password", async () => {
    const {user} = await createTestUser()
    render(<Settings user={user} mode="light" setMode={() => {}} />)
    await act(async () => {
      await userEvent.type(
        screen.getByLabelText("Current Password"),
        "testpassword",
      )
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })
    expect(screen.getByText("Please provide a new password")).toBeTruthy()
  })

  it("changes the password when the current one is correct", async () => {
    const {user} = await createTestUser()
    render(<Settings user={user} mode="light" setMode={() => {}} />)

    await act(async () => {
      await userEvent.type(
        screen.getByLabelText("Current Password"),
        "testpassword",
      )
      await userEvent.type(screen.getByLabelText("New Password"), "newpass1")
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })

    await waitFor(() => {
      expect(screen.getByText("Password updated")).toBeTruthy()
    })

    // Prove the password was actually changed, both ways.
    await new Promise(resolve => {
      user.auth("testuser", "newpass1", err => {
        expect(err).toBeNull()
        resolve()
      })
    })
    await waitFor(async () => {
      const err = await new Promise(resolve => {
        user.auth("testuser", "testpassword", resolve)
      })
      expect(err).toBe("Wrong username or password")
    })
  })

  it("shows an error and leaves the password unchanged when the current password is wrong", async () => {
    const {user} = await createTestUser()
    render(<Settings user={user} mode="light" setMode={() => {}} />)

    await act(async () => {
      await userEvent.type(screen.getByLabelText("Current Password"), "wrong")
      await userEvent.type(screen.getByLabelText("New Password"), "newpass1")
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })

    await waitFor(() => {
      expect(screen.getByText("Wrong username or password")).toBeTruthy()
    })

    await waitFor(async () => {
      const err = await new Promise(resolve => {
        user.auth("testuser", "testpassword", resolve)
      })
      expect(err).toBeNull()
    })
  })

  it("logs out, clears stored session info, and redirects to /login", async () => {
    const {user} = await createTestUser()
    sessionStorage.setItem("name", "Alice")
    sessionStorage.setItem("code", "abc")
    localStorage.setItem("name", "Alice")
    localStorage.setItem("code", "abc")

    render(<Settings user={user} mode="light" setMode={() => {}} />)
    await userEvent.click(screen.getByRole("button", {name: "Logout"}))

    expect(user.is).toBeFalsy()
    expect(sessionStorage.getItem("name")).toBeNull()
    expect(sessionStorage.getItem("code")).toBeNull()
    expect(localStorage.getItem("name")).toBeNull()
    expect(localStorage.getItem("code")).toBeNull()
    expect(window.location).toBe("/login")
  })
})
