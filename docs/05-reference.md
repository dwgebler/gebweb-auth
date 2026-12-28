# Reference

## Options

| Option | Default | Meaning |
|---|---|---|
| `providers` | none | Provider clients by name, or functions returning them. Names use lowercase letters, digits, `-` and `_` |
| `relyingParty` | none | Turns on passkeys |
| `provision` | refuse | Creates a user for a provider account nobody has linked |
| `onMethodChange` | none | Called when a sign-in method is added or removed |
| `homePath` | `/` | Where to go after signing in |
| `loginPath` | `/auth/login` | Where to go after a failure |
| `accountPath` | `/` | Where to go after a change |
| `recentSeconds` | `900` | How long after signing in a user may change sign-in methods |

## Your UserProvider

Beyond what Gebweb asks for, it must:

- return `""` from `passwordHashOf` for users without a password;
- return null from `findById` for disabled users. Passkeys and providers never call `findByEmail`, so a check only there would be
  bypassed.

## Routes

| Route | Purpose |
|---|---|
| `GET /auth/social/{provider}` | Start signing in. Optional `return_to`, a path on your site |
| `POST /auth/social/{provider}/link` | Link a provider to the signed-in user |
| `GET` or `POST /auth/social/{provider}/callback` | Where the provider returns |
| `POST /auth/social/{provider}/backchannel-logout` | Lets the provider end a user's sessions |
| `GET` and `POST /auth/confirm` | Confirm who you are: `password`, and `code` when two-factor is on |
| `GET /auth/methods` | The user's sign-in methods |
| `POST /auth/identities/{id}/remove` | Unlink a provider |
| `POST /auth/passkeys/options`, `POST /auth/passkeys` | Add a passkey |
| `POST /auth/passkeys/login/options`, `POST /auth/passkeys/login` | Sign in with a passkey |
| `POST /auth/passkeys/{id}/rename`, `POST /auth/passkeys/{id}/remove` | Rename or remove a passkey |
| `GET /auth/passkeys.js` | The browser script |

Provider routes exist only when there are providers, and passkey routes only with a `relyingParty`.

## Error codes

Clients that do not ask for HTML get a JSON problem document, with a `code` that stays the same between versions and a `detail` that you
can show to users.

| Code | Meaning |
|---|---|
| `sign_in` | Nobody is signed in |
| `confirm_first` | Send the user to `/auth/confirm` |
| `verify_email` | They must verify their address first |
| `flow_expired` | It took too long, or was already used. Start again |
| `cancelled` | The user refused at the provider |
| `account_not_linked` | Nobody has linked that provider account, and `provision` refused |
| `already_linked`, `already_registered` | It belongs to a user already |
| `last_method` | It is the user's only way to sign in |
| `not_found`, `unknown_provider`, `unknown_passkey` | There is no such thing here |
| `provider_unavailable` | The provider could not be reached |
| `try_again` | Another request is creating this account |
| `wrong_password`, `code_required`, `wrong_code`, `no_password`, `locked` | From `/auth/confirm` |
| `malformed_request`, `unsupported` | The request, or the provider's logout notice, cannot be used |

Any other code comes from [geblang-auth](https://github.com/dwgebler/geblang-auth/blob/v1.0.0/docs/06-errors.md).

## Plugin methods

```gb
let plugin = gebweb_auth.AuthPlugin(options);
gebweb.plugin(app, plugin);
```

| Method | Use |
|---|---|
| `plugin.completeLogin(request, response, user, remember)` | Sign in a user whom your own route has fully checked, including two-factor. Takes and returns dicts, and counts as a recent sign-in |
| `plugin.signedInRecently(request, user)` | Guard your own sensitive actions the same way |
| `plugin.forgetUser(userId)` | Delete a user's passkeys and links |

## Tables

`gebweb_auth_identities`, `gebweb_auth_passkeys` and `gebweb_auth_pending` are created at startup, in the database that
`gebweb.authFlows` uses. To create them in a migration instead, call `gebweb_auth.migrate(connection)`. SQLite, PostgreSQL and MySQL work.

## Transactions

With Gebweb's request-wide transactions, the provider routes are left out, so that waiting for a provider does not hold a database
connection. All other routes take part.
