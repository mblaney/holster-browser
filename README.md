Holster-browser provides shared React components for [Holster](https://github.com/mblaney/holster) applications. It handles authentication UI, settings, and the app bar, so that apps built on Holster don't need to reimplement this infrastructure.

### Install

```
npm install @mblaney/holster-browser
```

Peer dependencies: `@mblaney/holster`, `@mui/material`, `@mui/icons-material`, `@emotion/react`, `@emotion/styled`, and `react`.

### Usage

```jsx
import {
  Login,
  Register,
  Signup,
  RequestCode,
  ValidateEmail,
  ResetPassword,
  UpdatePassword,
  Settings,
  LoginCodes,
  SearchAppBar,
  useAccountSync,
  useDataKey,
} from "@mblaney/holster-browser"
```

Components are designed to work with [holster-router](https://github.com/mblaney/holster-router) on the server side.

#### SearchAppBar

The app bar used across all pages. Pass an `appBar` identity object with `name`, `icon`, `iconSx`, and `menuItems` to configure the app's appearance and navigation.

```jsx
const appBar = {
  name: "myapp",
  icon: MyIcon,
  iconSx: theme => ({...theme.applyStyles("dark", {color: "red"})}),
  menuItems: [
    {label: "Home", onClick: () => (window.location = "/")},
    {label: "Settings", onClick: () => (window.location = "/settings")},
  ],
}

<SearchAppBar
  {...appBar}
  mode={mode}
  setMode={setMode}
  title="Current group"
  onTitleClick={handleTitleClick}
  onHomeClick={handleHomeClick}
  onSearch={handleSearch}
  searchQuery={searchQuery}
/>
```

`onSearch` is called when Enter is pressed with at least 3 characters, for a search that loads results. `onSearchChange` is called with the text as it's typed, for searching what's already on the page, and `searchPlaceholder` says what's searched. A page without anything to search can pass `showSearch={false}` to hide the input. The input keeps its own text, so give the app bar a different `key` on each page to start it empty.

`status` shows a small glowing dot at the right of the app bar, such as a sync state. It takes a `color` and a `label`, which is shown on hover and read by screen readers, for example `status={{color: "green", label: "Up to date"}}`.

#### Auth components

`Login`, `Register`, `Signup`, `RequestCode`, `ValidateEmail`, `ResetPassword`, and `UpdatePassword` render only their own form content (fields, submit button, status message) — no page container, card, or app bar. This keeps holster-browser out of the business of page layout, so each app is free to wrap them however it likes, including its own home nav or logo.

`Register` needs the login code supplied up front (obtained via the waitlist flow or shared directly). `Signup` instead has the server assign a login code automatically from a pool (see the `signup` option in [holster-router](https://github.com/mblaney/holster-router)); the code isn't provided by the client, it's sent back in the sign up email that also asks the user to validate their address.

Each component's props:

| Component        | Props                                                     |
| ---------------- | --------------------------------------------------------- |
| `Login`          | `user`, `host`                                            |
| `Register`       | `user`                                                    |
| `Signup`         | `user`                                                    |
| `RequestCode`    | _(none)_                                                  |
| `ValidateEmail`  | `code`, `validate`                                        |
| `ResetPassword`  | `loggedIn`                                                |
| `UpdatePassword` | `user`, `loggedIn`, `current`, `code`, `reset`, `migrate` |

`ValidateEmail`'s `code`/`validate` and `UpdatePassword`'s `current`/`code`/`reset` come from the query params on the links in the sign up and reset-password emails respectively.

A password reset gives the account new keys, so `UpdatePassword` copies the account's data from its previous keys. `migrate` lists the nodes to copy, and defaults to `["public"]`. Data encrypted with the account's own keys can't be read after a reset, so encrypt anything you copy with `useDataKey` instead.

Wrap them in your own layout, e.g.:

```jsx
const FormLayout = ({loggedIn, mode, setMode, appBar, children}) => (
  <>
    {loggedIn && <SearchAppBar mode={mode} setMode={setMode} {...appBar} />}
    <Container maxWidth="sm">
      <Grid container>
        <Grid item xs={12}>
          <Card sx={{mt: 2}}>
            <CardContent>{children}</CardContent>
          </Card>
        </Grid>
      </Grid>
    </Container>
  </>
)

<FormLayout loggedIn={!!user.is} mode={mode} setMode={setMode} appBar={appBar}>
  <Login user={user} host={host} />
</FormLayout>
```

#### Settings

A base settings page with name greeting, password change, and logout. Pass app-specific content as `children`, which renders between the greeting and password cards.

```jsx
<Settings
  user={user}
  mode={mode}
  setMode={setMode}
  appBar={appBar}
  buildDate={buildDate}
>
  <LoginCodes user={user} host={host} code={code} />
  {/* other app-specific settings */}
</Settings>
```

#### LoginCodes

Displays available login codes for sharing with new users. Returns null when no codes are available.

#### useAccountSync

A hook that listens to the host accounts list and keeps the user's contacts in sync. When a contact's public key changes it re-shares any encrypted data under the new key, and adds new contacts automatically when they were referred by the current user.

```jsx
const accountsReady = useAccountSync(holster, user, host, code)
```

Returns a boolean that becomes `true` once the accounts list has been received for the first time.

#### useDataKey

A hook that returns the data key holster-router shares with the account when its `dataKeys` option is set, or `null` until it's available. Use it to encrypt the account's own data so only the account and the host can read it. The host re-shares the key after a password reset, so the data stays readable with the account's new keys.

The key is in SEA's pair format, so it can be passed straight to `SEA.encrypt` and `SEA.decrypt`:

```jsx
const dataKey = useDataKey(holster, user, host, code)

const enc = await holster.SEA.encrypt({url}, dataKey)
const data = await holster.SEA.decrypt(enc, dataKey)
```

To use a value as a key without revealing it, `SEA.work` with one iteration and the data key gives the same id for the value each time. One iteration of PBKDF2 is an HMAC keyed with the data key, so the id can't be matched to the value without it:

```jsx
const {epriv: id} = await holster.SEA.work(dataKey.epriv, url, 1)
```

#### Media

Images, audio and video stored with holster can be given to `img`, `audio` and `video` elements as an address, so they load, stream and seek as they would from a server, and work offline once they're stored. The app's service worker answers requests for the address, and asks the page for each range, which reads it with holster from wherever this browser keeps files, fetching any of it that isn't stored yet.

In the service worker, call `serveMedia()` before any other fetch handlers, so they don't answer media requests first. Calling `self.skipWaiting()` as well lets a new service worker serve media in pages that are already open, rather than waiting for every tab to close:

```js
import {serveMedia} from "@mblaney/holster-browser/src/serveMedia.js"

serveMedia()
self.skipWaiting()
```

In the app, call `useServeMedia` once, then pass a property holding a file to `mediaUrl` to get its address:

```jsx
import {mediaUrl, useServeMedia} from "@mblaney/holster-browser"

useServeMedia(holster)

const photo = await holster.get("media").next("photo")
<img src={mediaUrl(photo.blob)} alt="" />
```

`mediaUrl` returns `/media/<ref>`, or `null` when the value isn't a reference to a file. A range is answered with at most 1MB, and the element asks for more as it plays.
