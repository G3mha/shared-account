# shared-account

The account screen [Trophy Rooms](https://trophyrooms.org) and [Shiny Radar](https://shinyradar.org) share. Both apps use one login, and one name, picture, bio and set of handles for it. This package holds everything about that account that both websites need, so it's written once:

- `SharedAccount`: the profile, email and password, and connected accounts
- `SharedAccountNotice`: tells people once that the two apps share an account
- `PROVIDERS`, `SOCIAL_NETWORKS`, the length limits, and the picture crop and upload, for the parts of each site that have their own layout

The record itself is in the Trophy Rooms backend, which serves it at `/shared-profile` and checks every rule again.

## Using it

Install a release, so the version is pinned:

```bash
npm install https://github.com/G3mha/shared-account/releases/download/v1.0.0/shared-account-1.0.0.tgz
```

The markup uses Tailwind 4 and shadcn's color names (`muted`, `muted-foreground`, `border`, `background`, `foreground`, `ring`). Tell Tailwind to read it, with the path from your CSS file:

```css
@source "../node_modules/shared-account/dist";
```

Each site passes its own button, inputs, alert and heading as `ui` (see `src/ui.ts`), so the screen looks like the rest of that site.

## Releasing

```bash
npm version minor && npm test && npm pack
git push --follow-tags
gh release create v1.1.0 shared-account-1.1.0.tgz
```

Then install the new release in both sites.
