import {describe, it, expect, beforeEach, vi} from "vitest"
import {render, screen, act, waitFor} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import ValidateEmail from "../ValidateEmail.jsx"

function mockFetchResponse(ok, text) {
  return Promise.resolve({ok, text: () => Promise.resolve(text)})
}

describe("ValidateEmail Component", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn())
    delete window.location
    window.location = {href: ""}
  })

  it("renders the validate prompt", () => {
    render(<ValidateEmail />)
    expect(screen.getByText("Validate your email address:")).toBeTruthy()
    expect(screen.getByRole("button", {name: "Validate"})).toBeTruthy()
  })

  it("posts the code and validate params, and redirects on success", async () => {
    fetch.mockReturnValue(mockFetchResponse(true, "Email validated"))
    render(<ValidateEmail code="abc123" validate="token456" />)

    await act(async () => {
      await userEvent.click(screen.getByRole("button", {name: "Validate"}))
    })

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/validate-email"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({code: "abc123", validate: "token456"}),
      }),
    )
    expect(screen.getByText("Email validated")).toBeTruthy()

    await waitFor(() => expect(window.location).toBe("/"), {timeout: 1500})
  })

  it("shows the error and does not redirect on failure", async () => {
    fetch.mockReturnValue(mockFetchResponse(false, "Invalid or expired link"))
    render(<ValidateEmail />)

    await act(async () => {
      await userEvent.click(screen.getByRole("button", {name: "Validate"}))
    })

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/validate-email"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({code: null, validate: null}),
      }),
    )
    expect(screen.getByText("Invalid or expired link")).toBeTruthy()

    await new Promise(resolve => setTimeout(resolve, 1100))
    expect(window.location).toEqual({href: ""})
  })
})
