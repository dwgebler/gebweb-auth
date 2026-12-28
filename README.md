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
        return users.create(profile.email);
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
| `recentSeconds` | `900` | How recent a sign-in must be to change sign-in methods |

**Never return an existing user from `provision` because the email matches.** Whoever created that
account may not own the address. Refuse, and let the person sign in and link the provider instead.

For users without a password, your `UserProvider` must return `""` from `passwordHashOf`.

## Routes

| Route | Purpose |
|---|---|
| `GET /auth/social/{provider}` | Start signing in. Optional `return_to`, a path on your site |
| `POST /auth/social/{provider}/link` | Link a provider to the signed-in user |
| `GET` or `POST /auth/social/{provider}/callback` | Where the provider returns. Register this address with it |
| `POST /auth/social/{provider}/backchannel-logout` | Lets the provider end a user's sessions |
| `POST /auth/passkeys/options`, `POST /auth/passkeys` | Add a passkey |
| `POST /auth/passkeys/login/options`, `POST /auth/passkeys/login` | Sign in with a passkey |
| `POST /auth/passkeys/{id}/rename` | Rename a passkey |
| `POST /auth/passkeys/{id}/remove`, `POST /auth/identities/{id}/remove` | Remove a method. The last one cannot be removed |
| `GET /auth/methods` | The user's sign-in methods, as JSON |
| `GET /auth/passkeys.js` | The browser script |

Browsers get redirects with [flash messages](https://github.com/dwgebler/gebweb); other clients get
JSON, with a stable `code` on failures. `sign_in_again` means the last sign-in is too old for the
change: send the user to sign in again, by any method.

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
- **Your own sign-in routes** should call `plugin.completeLogin(request, response, user)`, so the
  sign-in counts as recent.
- **Tables:** `gebweb_auth_identities`, `gebweb_auth_passkeys` and `gebweb_auth_pending` are created on
  first use. Call `gebweb_auth.migrate(connection)` to create them at startup instead.

## Development

`make GEBWEB=/path/to/gebweb` checks the code and runs the tests on both Geblang backends. It expects
`geblang-auth` beside this folder; set `GEBAUTH` if it is elsewhere.
