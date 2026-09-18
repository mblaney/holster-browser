import {describe, it, expect, beforeEach, vi} from "vitest"
import {render, screen, act} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import ResetPassword from "../ResetPassword.jsx"

function mockFetchResponse(ok, text) {
  return Promise.resolve({ok, text: () => Promise.resolve(text)})
}

describe("ResetPassword Component", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn())
  })

  it("renders the reset form", () => {
    render(<ResetPassword />)
    expect(screen.getByText("Reset Password")).toBeTruthy()
    expect(screen.getByLabelText("Email")).toBeTruthy()
    expect(screen.getByLabelText("Login code")).toBeTruthy()
  })

  it("shows already logged in and disables submit when loggedIn is true", () => {
    render(<ResetPassword loggedIn={true} />)
    expect(screen.getByText("Already logged in")).toBeTruthy()
    expect(screen.getByRole("button", {name: "Submit"})).toBeDisabled()
  })

  it("requires an email", async () => {
    render(<ResetPassword />)
    await act(async () => {
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })
    expect(screen.getByText("Please provide your email")).toBeTruthy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("submits the email and code, and shows the response message", async () => {
    fetch.mockReturnValue(mockFetchResponse(true, "Check your email"))
    render(<ResetPassword />)

    await act(async () => {
      await userEvent.type(screen.getByLabelText("Email"), "alice@test.com")
      await userEvent.type(screen.getByLabelText("Login code"), "abc123")
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/reset-password"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({email: "alice@test.com", code: "abc123"}),
      }),
    )
    expect(screen.getByText("Check your email")).toBeTruthy()
  })
})
