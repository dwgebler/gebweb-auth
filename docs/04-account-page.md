# Let users manage how they sign in

## Show what they have

`GET /auth/methods` answers with the signed-in user's sign-in methods:

```json
{
  "password": true,
  "identities": [
    {"id": "...", "label": "ada@example.com", "createdAt": 1767000000, "lastUsedAt": 1767000000, "provider": "google"}
  ],
  "passkeys": [
    {"id": "...", "label": "My laptop", "createdAt": 1767000000, "lastUsedAt": 1767000000}
  ],
  "canChange": true
}
```

Times are Unix seconds. Labels come from users and providers, so escape them.

## Rename and remove

| Request | What it does |
|---|---|
| `POST /auth/passkeys/{id}/rename` with `{"name": "..."}` | Renames a passkey |
| `POST /auth/passkeys/{id}/remove` | Removes a passkey |
| `POST /auth/identities/{id}/remove` | Unlinks a provider |

Forms need a hidden `_csrf` field, and `fetch` an `X-CSRF-Token` header, as in the rest of Gebweb. Browsers sending a form are sent
back to `accountPath` with a flash message. Other clients get JSON.

A user cannot remove their only way to sign in. That gives the code `last_method`.

## Confirm it's you

Someone who finds a browser signed in must not be able to add their own passkey. So before any change except renaming, the user must
have signed in within the last 15 minutes. `recentSeconds` changes that. A remember-me cookie does not count.

Otherwise the answer has the code `confirm_first`. Browsers sending a form are taken to `/auth/confirm`. From a script, send them there
yourself. That page asks for the password, and the two-factor code if they have one, or offers their passkey or provider. Afterwards it
returns to `accountPath`, where they can try again.

`canChange` in the list above tells you beforehand.

A second code, `verify_email`, means the user must verify their address first. It stops someone from registering another person's address
and keeping a passkey on the account after its owner recovers it.

## Tell users about changes

Send an email whenever a method is added or removed:

```gb
let onMethodChange = func(any user, string change, string label): void {
    sendEmail(user, "Your sign-in methods changed: ${change} (${label})");
};
```

Pass it as the `onMethodChange` option. `change` is `passkey_added`, `passkey_removed`, `identity_added` or `identity_removed`.

After a password reset, passkeys and linked providers stay in place. Show the list, so that the user can remove any they do not
recognise.

## When you delete a user

```gb
plugin.forgetUser(userId);
```

Without this, the person could not sign up again with the same provider. If your database reuses IDs, their sign-in methods would also
pass to someone else.
