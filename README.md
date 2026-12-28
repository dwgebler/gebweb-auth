# gebweb-auth

Social sign-in and passkeys for [Gebweb](https://github.com/dwgebler/gebweb) apps. It adds to
`gebweb.authFlows`, which keeps handling passwords, two-factor codes, sessions and lockout.

**Status:** in development, not yet released. Needs Geblang 1.55 and Gebweb 1.19.1 or later.

## Install

List all three packages in your app's `geblang.yaml`. `geblang install` fetches only what the app
itself lists.

- `github.com/dwgebler/gebweb`
- `github.com/dwgebler/geblang-auth`
- `github.com/dwgebler/gebweb-auth`

## Set up

Configure sessions and `gebweb.authFlows` first, as in Gebweb's account flows guide. Then:

```gb
import gebauth.providers as providers;
import gebauth.webauthn as webauthn;
import gebweb;
import gebweb_auth;

gebweb.plugin(app, gebweb_auth.AuthPlugin({
    "providers": {
        # A function, so the app still starts when the provider is unreachable.
        "google": func(): any {
            return providers.google({
                "clientId": googleId,
                "clientSecret": googleSecret,
                "redirectUri": "https://example.com/auth/social/google/callback",
            });
        },
    },
    "relyingParty": webauthn.RelyingParty({
        "id": "example.com",
        "name": "Example",
        "origins": ["https://example.com"],
    }),
    "provision": func(any profile): any {
        if (profile.email == null || users.findByEmail(profile.email) != null) {
            return null;
        }
        # The provider vouched for this address, so create the user as verified.
        return users.create(profile.email, verified: true);
    },
    "homePath": "/account",
    "accountPath": "/account",
}));
```

| Option | Default | Meaning |
|---|---|---|
| `providers` | none | Provider clients by name, or functions returning them |
| `relyingParty` | none | Turns on passkeys |
| `provision` | refuse | Creates a user for a provider account nobody has linked. Return null to refuse |
| `onMethodChange` | none | `func(user, change, label)`, called when a sign-in method is added or removed. Email the user from here |
| `homePath` | `/` | Where to go after signing in |
| `loginPath` | `/auth/login` | Where to go after a failure |
| `accountPath` | `/` | Where to go after linking or removing a method |
| `recentSeconds` | `900` | How long after confirming who they are a user may change sign-in methods |

**Never return an existing user from `provision` because the email matches.** Whoever created that
account may not own the address. Refuse, and let the person sign in and link the provider instead.

Your `UserProvider` also needs to:

- return `""` from `passwordHashOf` for users without a password;
- return null from `findById` for disabled users. Passkeys and providers never call `findByEmail`, so a
  check only there would be bypassed.

When you delete a user, call `plugin.forgetUser(id)`. Otherwise the person cannot sign up again with the
same provider, and a database that reuses ids could hand their sign-in methods to someone else.

## Routes

| Route | Purpose |
|---|---|
| `GET /auth/social/{provider}` | Start signing in. Optional `return_to`, a path on your site |
| `POST /auth/social/{provider}/link` | Link a provider to the signed-in user |
| `GET` or `POST /auth/social/{provider}/callback` | Where the provider returns. Register this address with it |
| `POST /auth/social/{provider}/backchannel-logout` | Lets the provider end a user's sessions |
| `GET /auth/confirm`, `POST /auth/confirm` | Confirm who you are before a change: `password`, and `code` when two-factor is on |
| `POST /auth/passkeys/options`, `POST /auth/passkeys` | Add a passkey |
| `POST /auth/passkeys/login/options`, `POST /auth/passkeys/login` | Sign in with a passkey |
| `POST /auth/passkeys/{id}/rename` | Rename a passkey |
| `POST /auth/passkeys/{id}/remove`, `POST /auth/identities/{id}/remove` | Remove a method. The last one cannot be removed |
| `GET /auth/methods` | The user's sign-in methods, as JSON |
| `GET /auth/passkeys.js` | The browser script |

Browsers get redirects with [flash messages](https://github.com/dwgebler/gebweb); other clients get
JSON, with a stable `code` on failures. Two codes need handling when a user changes sign-in methods:

- `confirm_first`: send them to `/auth/confirm`. A password sign-in alone is not enough. Signing in with
  a passkey or provider counts as confirming.
- `verify_email`: they must verify their address first. This stops someone registering another person's
  address and keeping a passkey on the account after its owner recovers it.

## Pages

Gebweb's built-in sign-in page has no passkey or provider buttons, so supply your own login template.
Templates receive `authProviders`, the provider names. A passkey button needs this much:

```html
<meta name="csrf-token" content="{{ csrf }}">
<input name="email" type="email" autocomplete="username webauthn">
<button id="passkey">Sign in with a passkey</button>
<script type="module" nonce="{{ cspNonce }}">
  import { signInWithPasskey } from "/auth/passkeys.js";
  document.getElementById("passkey").onclick = async () => {
    location.assign((await signInWithPasskey()).redirect);
  };
</script>
```

`signInWithPasskey({ autofill: true })` offers passkeys inside the email field. `addPasskey(name)`
adds one for the signed-in user. Without the `nonce`, Gebweb's security policy blocks the script.
[examples/demo](examples/demo) has complete pages.

## How it behaves

- **Two-factor:** a passkey used with a PIN or biometric counts as both factors. Provider sign-ins and
  other passkeys still ask for the code when the user has two-factor on.
- **Unfinished sign-ins** are kept in the database for a few minutes, tied to the browser by a cookie,
  and work once.
- **Your own sign-in routes** can call `plugin.completeLogin(request, response, user)` once they have
  fully checked who the user is, including two-factor. That counts as confirming.
- **Request-wide transactions** (`{"all": true}`) also cover provider callbacks, which wait for the provider
  and hold a database connection meanwhile. Limit them to the methods that write, for example
  `{"all": true, "methods": ["POST", "PUT", "PATCH", "DELETE"]}`: providers return with a `GET`.
- **Password resets** leave passkeys and linked providers in place. Show users their methods afterwards.
- **Tables:** `gebweb_auth_identities`, `gebweb_auth_passkeys` and `gebweb_auth_pending` are created at
  startup. `gebweb_auth.migrate(connection)` creates them from a migration script instead.

## Development

`make GEBWEB=/path/to/gebweb` checks the code and runs the tests on both Geblang backends. It expects
`geblang-auth` beside this folder; set `GEBAUTH` if it is elsewhere.
