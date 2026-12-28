# gebweb-auth

Social sign-in and passkeys for [Gebweb](https://github.com/dwgebler/gebweb) apps. It adds routes, storage and a browser script to
Gebweb's account flows, which keep handling passwords, two-factor codes, sessions and lockout.

Users can sign in with Google, Microsoft, Apple, GitLab, GitHub or any OpenID Connect provider, add passkeys, and manage both from
their account page.

## Install

Needs Geblang 1.55.2 or later. Install all three packages in your app:

```sh
geblang install https://github.com/dwgebler/gebweb@1.19.3
geblang install https://github.com/dwgebler/geblang-auth@v1.0.0
geblang install https://github.com/dwgebler/gebweb-auth@v1.0.0
```

## A first look

In an app that already uses `gebweb.authFlows`:

```gb
import gebauth.providers as providers;
import gebauth.webauthn as webauthn;
import gebweb;
import gebweb_auth;

gebweb.plugin(app, gebweb_auth.AuthPlugin({
    "providers": {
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
    "homePath": "/account",
    "accountPath": "/account",
}));
```

Users can now sign in at `/auth/social/google`, and with a passkey from your login page.

## Try it

The [demo](examples/demo) has passwords, passkeys and provider sign-in. It needs no setup:

```sh
git clone https://github.com/dwgebler/gebweb-auth && cd gebweb-auth/examples/demo
geblang install
geblang src/demo.gb
```

## Guides

1. [Getting started](docs/01-getting-started.md): a complete app from an empty folder
2. [Sign in with a provider](docs/02-providers.md)
3. [Passkeys](docs/03-passkeys.md)
4. [Let users manage how they sign in](docs/04-account-page.md)
5. [Reference](docs/05-reference.md): options, routes, error codes and tables
6. [Going live](docs/06-going-live.md): a checklist

## What has been tested

The tests run on both Geblang backends, and the storage also on PostgreSQL and MySQL. In Chromium, provider sign-in runs against a
real Keycloak server, and passkeys with a simulated device.

Google, Microsoft, Apple, GitLab and GitHub have not been tried with real accounts yet, and neither have physical security keys.
Please [open an issue](https://github.com/dwgebler/gebweb-auth/issues) if one misbehaves.

## Development

`make GEBWEB=/path/to/gebweb` checks the code and runs the tests. It expects `geblang-auth` beside this folder; set `GEBAUTH` if it
is elsewhere. `make interop` also needs Docker, Node and Playwright. The [changelog](CHANGELOG.md) lists what changed.
