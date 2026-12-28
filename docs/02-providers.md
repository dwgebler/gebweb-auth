# Sign in with a provider

## Add providers

```gb
import gebauth.oidc as oidc;
import gebauth.providers as providers;

dict<string, any> social = {
    "google": func(): any {
        return providers.google({
            "clientId": googleId,
            "clientSecret": googleSecret,
            "redirectUri": "https://example.com/auth/social/google/callback",
        });
    },
    "work": func(): any {
        return oidc.discover("https://id.example.com", {
            "clientId": workId,
            "clientSecret": workSecret,
            "redirectUri": "https://example.com/auth/social/work/callback",
        });
    },
};
```

Pass it as the `providers` option. The names, `google` and `work` here, are yours to choose and appear in the addresses. Register
each `redirectUri` with its provider: it is always `/auth/social/`, the name, then `/callback`.

Each value is a function so that your app still starts when a provider cannot be reached. It runs when someone first uses the
provider.

The [geblang-auth guide](https://github.com/dwgebler/geblang-auth/blob/v1.0.0/docs/01-sign-in.md#provider-notes) covers Microsoft,
Apple, GitLab and GitHub. Apple returns in a different way from the others, and this package handles that for you.

## Link to them

```html
{% for name in authProviders %}
<a href="/auth/social/{{ name }}">Continue with {{ name }}</a>
{% endfor %}
```

Every template can use `authProviders`. Add `?return_to=/orders` to send the user to a page on your site afterwards.

## Decide who gets an account

When someone signs in with a provider account that nobody has linked, `provision` decides what happens:

```gb
let provision = func(gebweb_auth.SocialProfile profile): any {
    if (profile.email == null || findByEmail(profile.email as string) != null) {
        return null;
    }
    return createUser(profile.email as string, profile.name ?? "");
};
```

Return a new user, or null to refuse. Without `provision`, only people who linked the provider before can sign in with it.

| Field | Meaning |
|---|---|
| `profile.provider` | The name you gave it |
| `profile.email` | The address, or null unless the provider vouches for it. You can mark it as verified |
| `profile.name` | As the provider reports it, or null. Treat it as user input |
| `profile.login` | The claims and tokens, as in geblang-auth |

**Never return an existing user because the email matches.** Whoever created that account may not own the address. Refuse, as above,
and let the person sign in another way and link the provider.

If `provision` writes several rows that belong together, open a transaction in it.

## Link a provider to an account

From your account page, for a user who is signed in:

```html
<form method="post" action="/auth/social/google/link">
  <input type="hidden" name="_csrf" value="{{ csrf }}">
  <button>Link Google</button>
</form>
```

The user must have [signed in recently](04-account-page.md#confirm-its-you).

## Two-factor codes

A user who has turned on two-factor codes is asked for one after a provider sign-in too.

## Let the provider sign users out

If your provider supports back-channel logout, register `https://example.com/auth/social/work/backchannel-logout` with it. When a
user's session ends there, all their sessions in your app end too. GitHub does not support this.
