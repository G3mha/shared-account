# shared-account

The account screen [Trophy Rooms](https://trophyrooms.org) and [Shiny Radar](https://shinyradar.org) share. Both apps use one login, and one name, picture, bio and set of handles for it. This repo holds what they'd otherwise each write, as an npm package for the websites and a Swift package for the iPhone apps.

The npm package has everything about that account that both websites need:

- `SharedAccount`: the profile, email and password, and connected accounts
- `SharedAccountNotice`: tells people once that the two apps share an account
- `PROVIDERS`, `SOCIAL_NETWORKS`, the length limits, and the picture crop and upload, for the parts of each site that have their own layout

The record itself is in the Trophy Rooms backend, which serves it at `/shared-profile` and checks every rule again.

The Swift package has the toast both iPhone apps show their messages in:

- `Toaster` and `.toasts()`: one toast at a time over the page
- `.errorToast($error)`: a screen's own error in the same toast
- `SharedAccountNotice` and `.toastNotice { }`: the same one-time notice, floating like a toast

## Using it on the web

Install a release, so the version is pinned:

```bash
npm install https://github.com/G3mha/shared-account/releases/download/v1.2.0/shared-account-1.2.0.tgz
```

The markup uses Tailwind 4 and shadcn's color names (`muted`, `muted-foreground`, `border`, `background`, `foreground`, `ring`). Tell Tailwind to read it, with the path from your CSS file:

```css
@source "../node_modules/shared-account/dist";
```

Each site passes its own button, icons, inputs, alert, heading and dialog as `ui` (see `src/ui.ts`), so the screen looks like the rest of that site.

## Using it in an iPhone app

Add `https://github.com/G3mha/shared-account` as a package in Xcode, from the version you want, and link `SharedAccount`. It needs iOS 26.

Give it the app's colors once, at the root:

```swift
.environment(\.toastColors, ToastColors(text: …, secondaryText: …, card: …, error: …, link: …))
```

## Releasing

```bash
swift test && npm version minor && npm test && npm pack
git push --follow-tags
gh release create v1.2.0 shared-account-1.2.0.tgz
```

Then install the new release in both sites, and update the package in both apps. The tag is the version of both packages.
