# Demo

Passwords, passkeys, and Google and GitHub sign-in, with accounts kept in memory.

1. Set `GEBLANG_PATH` to your `gebweb` and `geblang-auth` checkouts, separated by `:`.
2. In this folder, run `geblang src/demo.gb` and open <http://localhost:8080>.
3. Sign in as `ada@example.test` with the password `correct horse`, then add a passkey.

For Google or GitHub, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, or `GITHUB_CLIENT_ID` and
`GITHUB_CLIENT_SECRET`. Register the callback `http://localhost:8080/auth/social/google/callback`
(or `github`) with the provider.

For any other OpenID Connect provider, set `OIDC_ISSUER`, `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET`, and register
`http://localhost:8080/auth/social/sso/callback`.

`e2e/keycloak.mjs` signs in through a real Keycloak: run `make interop` in the package folder.
`e2e/passkeys.mjs` drives the demo in Chromium with a virtual passkey device. It needs Playwright.
