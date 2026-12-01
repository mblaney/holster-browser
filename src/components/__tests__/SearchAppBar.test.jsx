import {describe, it, expect, beforeEach, vi} from "vitest"
import {render, screen, act} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import HomeIcon from "@mui/icons-material/Home"
import SearchAppBar from "../SearchAppBar.jsx"

describe("SearchAppBar Component", () => {
  beforeEach(() => {
    delete window.location
    window.location = {href: ""}
  })

  it("renders the app name when no title is given", () => {
    render(<SearchAppBar name="MyApp" mode="light" setMode={() => {}} />)
    expect(screen.getByText("MyApp")).toBeTruthy()
  })

  it("renders a clickable title instead of the name when given", async () => {
    const onTitleClick = vi.fn()
    render(
      <SearchAppBar
        name="MyApp"
        title="My Project"
        onTitleClick={onTitleClick}
        mode="light"
        setMode={() => {}}
      />,
    )
    expect(screen.queryByText("MyApp")).toBeNull()
    await act(async () => {
      await userEvent.click(screen.getByText("My Project"))
    })
    expect(onTitleClick).toHaveBeenCalled()
  })

  it("navigates home on icon click by default, or calls onHomeClick when given", async () => {
    const onHomeClick = vi.fn()
    const {rerender} = render(
      <SearchAppBar
        name="MyApp"
        icon={HomeIcon}
        onHomeClick={onHomeClick}
        mode="light"
        setMode={() => {}}
      />,
    )
    await act(async () => {
      await userEvent.click(screen.getByLabelText("home"))
    })
    expect(onHomeClick).toHaveBeenCalled()
    expect(window.location).toEqual({href: ""})

    rerender(
      <SearchAppBar
        name="MyApp"
        icon={HomeIcon}
        mode="light"
        setMode={() => {}}
      />,
    )
    await act(async () => {
      await userEvent.click(screen.getByLabelText("home"))
    })
    expect(window.location).toBe("/")
  })

  it("calls onSearch only once the query reaches 3 characters", async () => {
    const onSearch = vi.fn()
    render(
      <SearchAppBar
        name="MyApp"
        onSearch={onSearch}
        mode="light"
        setMode={() => {}}
      />,
    )
    const input = screen.getByLabelText("search")

    await act(async () => {
      await userEvent.type(input, "ab{Enter}")
    })
    expect(onSearch).not.toHaveBeenCalled()

    await act(async () => {
      await userEvent.type(input, "c{Enter}")
    })
    expect(onSearch).toHaveBeenCalledWith("abc")
  })

  it("navigates to a search URL when no onSearch handler is given", async () => {
    render(<SearchAppBar name="MyApp" mode="light" setMode={() => {}} />)
    await act(async () => {
      await userEvent.type(screen.getByLabelText("search"), "abc{Enter}")
    })
    expect(window.location).toBe("/?search=abc")
  })

  it("clears the search on Escape", async () => {
    const onSearch = vi.fn()
    render(
      <SearchAppBar
        name="MyApp"
        onSearch={onSearch}
        mode="light"
        setMode={() => {}}
      />,
    )
    const input = screen.getByLabelText("search")
    await act(async () => {
      await userEvent.type(input, "abc{Escape}")
    })
    expect(input.value).toBe("")
    expect(onSearch).toHaveBeenCalledWith("")
  })

  it("clears the search via the clear button", async () => {
    const onSearch = vi.fn()
    render(
      <SearchAppBar
        name="MyApp"
        onSearch={onSearch}
        searchQuery="existing"
        mode="light"
        setMode={() => {}}
      />,
    )
    await act(async () => {
      await userEvent.click(screen.getByLabelText("clear search"))
    })
    expect(screen.getByLabelText("search").value).toBe("")
    expect(onSearch).toHaveBeenCalledWith("")
  })

  it("calls onSearchChange as the text changes, including when cleared", async () => {
    const onSearchChange = vi.fn()
    const onSearch = vi.fn()
    render(
      <SearchAppBar
        name="MyApp"
        onSearch={onSearch}
        onSearchChange={onSearchChange}
        mode="light"
        setMode={() => {}}
      />,
    )
    const input = screen.getByLabelText("search")
    await act(async () => {
      await userEvent.type(input, "ab")
    })
    expect(onSearchChange).toHaveBeenLastCalledWith("ab")
    // Typing alone doesn't search.
    expect(onSearch).not.toHaveBeenCalled()

    await act(async () => {
      await userEvent.click(screen.getByLabelText("clear search"))
    })
    expect(onSearchChange).toHaveBeenLastCalledWith("")
  })

  it("shows the given placeholder, and can hide the search input", () => {
    const {rerender} = render(
      <SearchAppBar
        name="MyApp"
        searchPlaceholder="Search feeds…"
        mode="light"
        setMode={() => {}}
      />,
    )
    const input = screen.getByLabelText("search")
    expect(input).toHaveAttribute("placeholder", "Search feeds…")
    expect(input).toBeVisible()

    rerender(
      <SearchAppBar
        name="MyApp"
        showSearch={false}
        mode="light"
        setMode={() => {}}
      />,
    )
    expect(screen.getByLabelText("search")).not.toBeVisible()
  })

  it("toggles light/dark mode via the switch and persists it", async () => {
    const setMode = vi.fn()
    const {container} = render(
      <SearchAppBar name="MyApp" mode="light" setMode={setMode} />,
    )
    // The switch lives in a Box hidden below the "md" breakpoint - jsdom
    // doesn't evaluate that media query, so getByRole treats it as
    // inaccessible. Reach the underlying input directly instead.
    const checkbox = container.querySelector('input[type="checkbox"]')
    await act(async () => {
      await userEvent.click(checkbox)
    })
    expect(setMode).toHaveBeenCalledWith("dark")
    expect(sessionStorage.getItem("mode")).toBe("dark")
  })

  it("renders menu items and fires their onClick when selected", async () => {
    const onClick = vi.fn()
    render(
      <SearchAppBar
        name="MyApp"
        mode="light"
        setMode={() => {}}
        menuItems={[{label: "Log out", onClick}]}
      />,
    )
    // The mobile menu (kept mounted but hidden) also contains an "Account"
    // item with the same label - the desktop icon button is the first one.
    const [accountButton] = screen.getAllByLabelText("account of current user")
    await act(async () => {
      await userEvent.click(accountButton)
    })
    const logOutItem = await screen.findByRole("menuitem", {name: "Log out"})
    await act(async () => {
      await userEvent.click(logOutItem)
    })
    expect(onClick).toHaveBeenCalled()
  })
})
