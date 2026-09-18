import {describe, it, expect, beforeEach, vi} from "vitest"
import {render, screen, act} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import RequestCode from "../RequestCode.jsx"

function mockFetchResponse(ok, text) {
  return Promise.resolve({ok, text: () => Promise.resolve(text)})
}

describe("RequestCode Component", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn())
  })

  it("renders the request form", () => {
    render(<RequestCode />)
    expect(screen.getByText("Request login code")).toBeTruthy()
    expect(screen.getByLabelText("Email")).toBeTruthy()
  })

  it("requires an email", async () => {
    render(<RequestCode />)
    await act(async () => {
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })
    expect(screen.getByText("Please provide your email")).toBeTruthy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("requests a code and clears the email on success", async () => {
    fetch.mockReturnValue(mockFetchResponse(true, "Login code sent"))
    render(<RequestCode />)

    await act(async () => {
      await userEvent.type(screen.getByLabelText("Email"), "alice@test.com")
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/request-login-code"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({email: "alice@test.com"}),
      }),
    )
    expect(screen.getByText("Login code sent")).toBeTruthy()
    expect(screen.getByLabelText("Email").value).toBe("")
  })

  it("shows the error and keeps the email on failure", async () => {
    fetch.mockReturnValue(mockFetchResponse(false, "Email not found"))
    render(<RequestCode />)

    await act(async () => {
      await userEvent.type(screen.getByLabelText("Email"), "alice@test.com")
      await userEvent.click(screen.getByRole("button", {name: "Submit"}))
    })

    expect(screen.getByText("Email not found")).toBeTruthy()
    expect(screen.getByLabelText("Email").value).toBe("alice@test.com")
  })
})
