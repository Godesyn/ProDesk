# SigKitt

Email signatures for a whole team, inside ProDesk. Served on its own address (dev port 5178).

The general rules every frontend follows (auth, context, env, cross-app sign-in) are in
`clients/_template/README.md` and `.agents/AGENTS.md`.

## Where things are

- `src/App.tsx`: the public pages anyone with the link can open (`/install/:key`, `/team/...`),
  then the shared `<AppSite>`: the public page for visitors, sign-in, and the app for signed-in people.
- `src/marketing/`: the public page. `builder.tsx` is the "Try it" builder, made with the real
  signature maker. Prices come from `marketing.prices`, never typed in.
- `src/app/`: the signed-in app. `SigkittApp.tsx` holds the routes, `screens/` one file per screen,
  `parts/` the pieces screens share (studio, preview, copy, people list, campaign banners).
- `src/public/`: the install page a person gets by email, and the public team pages.

The signature HTML itself is made in `packages/shared/src/signatures`, and the rules for what a
signature holds in `packages/server-shared/src/modules/signatures`. The server side is
`packages/server-shared/src/routers/sigkitt`.

## Roles

- Owners and admins of the brand: everything, including Billing and Settings.
- Staff with the `signatures` permission: editors (no Billing, settings locked).
- Anyone whose email matches a person in SigKitt: only their own signature.
