# Passkeys

## Turn them on

```gb
import gebauth.webauthn as webauthn;

let party = webauthn.RelyingParty({
    "id": "example.com",
    "name": "Example",
    "origins": ["https://example.com"],
});
```

Pass it as the `relyingParty` option. `id` is your domain. **Choose it carefully: changing it later makes every passkey useless.**
`origins` lists the exact addresses your pages use. The
[geblang-auth guide](https://github.com/dwgebler/geblang-auth/blob/v1.0.0/docs/02-passkeys.md#options) lists the other options.

## Add the browser script to your pages

The package serves a script at `/auth/passkeys.js`. Pages that use it need two things: a `csrf-token` tag in the head, and a `nonce`
on the script. Without the nonce, Gebweb's security policy blocks it.

```html
<meta name="csrf-token" content="{{ csrf }}">

<button id="passkey">Sign in with a passkey</button>
<p role="alert" id="error"></p>
<script type="module" nonce="{{ cspNonce }}">
  import { signInWithPasskey } from "/auth/passkeys.js";
  document.getElementById("passkey").onclick = async () => {
    try {
      location.assign((await signInWithPasskey()).redirect);
    } catch (error) {
      if (error.name !== "NotAllowedError") {
        document.getElementById("error").textContent = error.message;
      }
    }
  };
</script>
```

`NotAllowedError` means the user cancelled, so there is nothing to report.

| Function | What it does |
|---|---|
| `signInWithPasskey({ autofill, returnTo })` | Signs in. The answer's `redirect` says where to go |
| `addPasskey(name)` | Adds a passkey for the signed-in user |
| `supported()` | Whether this browser has passkeys. Hide the button if not |

Errors from the server have a `code`, listed in the [reference](05-reference.md#error-codes).

## Offer passkeys in the email field

Browsers can suggest passkeys when the user clicks into the form. Mark the field, and start waiting when the page loads:

```html
<input name="email" type="email" autocomplete="username webauthn">
<script type="module" nonce="{{ cspNonce }}">
  import { signInWithPasskey } from "/auth/passkeys.js";
  if (await window.PublicKeyCredential?.isConditionalMediationAvailable?.()) {
    location.assign((await signInWithPasskey({ autofill: true })).redirect);
  }
</script>
```

If the page also has a button, using it cancels the waiting request with an `AbortError`. The
[demo's login page](../examples/demo/templates/login.html) handles both.

## Let users add one

```html
<button id="add">Add a passkey</button>
<script type="module" nonce="{{ cspNonce }}">
  import { addPasskey } from "/auth/passkeys.js";
  document.getElementById("add").onclick = async () => {
    try {
      await addPasskey("My laptop");
    } catch (error) {
      if (error.code === "confirm_first") location.assign("/auth/confirm");
    }
  };
</script>
```

See [Confirm it's you](04-account-page.md#confirm-its-you) for `confirm_first`.

## Two-factor codes

A passkey used with a PIN, fingerprint or face counts as two factors, so no code is asked for. With a security key that was only
touched, users who have turned on two-factor codes are asked for one.
