# Getting started

This builds a small app from an empty folder: people sign in with a password, a passkey or GitHub. If you already have an app with
`gebweb.authFlows`, install the packages, copy the `gebweb.plugin(...)` call from step 2, and go on to the other guides.

## 1. Create the project

```sh
mkdir myapp && cd myapp
mkdir src templates
printf 'name: myapp\nversion: 0.0.1\nsource: src\n' > geblang.yaml
geblang install https://github.com/dwgebler/gebweb@1.19.3
geblang install https://github.com/dwgebler/geblang-auth@v1.0.0
geblang install https://github.com/dwgebler/gebweb-auth@v1.0.0
```

An app must list all three itself.

## 2. Write the app

`User`, `UserRepository` and `Users` tell Gebweb how to find your accounts. Its
[account flows guide](https://github.com/dwgebler/gebweb/blob/1.19.3/docs/40a-account-flows.md) explains them, and the setup calls in the
middle. The last call, `gebweb.plugin`, adds this package.

Save this as `src/main.gb`:

```gb
import crypt;
import db;
import gebauth.providers as providers;
import gebauth.webauthn as webauthn;
import gebweb;
import gebweb_auth;
import secrets;
import web.session as session;

@Entity("users")
class User {
    @Id
    ?int id = null;

    string email = "";

    string passwordHash = "";

    bool verified = false;
}

class UserRepository extends gebweb.SqlRepository<User> {
    func UserRepository(db.Connection conn) {
        parent(conn, User);
    }
}

class Users implements gebweb.UserProvider {
    UserRepository users;

    func Users(UserRepository users) {
        this.users = users;
    }

    func findByEmail(string email): ?any {
        return this.users.findOneBy({"email": email.lower()});
    }

    func findById(string id): ?any {
        try {
            return this.users.find(id.toInt());
        } catch (ValueError e) {
            return null;
        }
    }

    func idOf(any user): string {
        return (user as User).id as string;
    }

    func emailOf(any user): string {
        return (user as User).email;
    }

    func passwordHashOf(any user): string {
        return (user as User).passwordHash;
    }

    func setPasswordHash(any user, string hash): void {
        (user as User).passwordHash = hash;
        this.users.save(user as User);
    }

    func isVerified(any user): bool {
        return (user as User).verified;
    }

    func markVerified(any user): void {
        (user as User).verified = true;
        this.users.save(user as User);
    }
}

class Pages extends gebweb.Controller {
    func Pages() {
        parent();
    }

    @Get("/")
    func home(): any {
        return this.redirect("/account", 303);
    }

    @Get("/account")
    @Auth
    func account(gebweb.Request request, User user): any {
        return this.view(request, "account.html", {"email": user.email});
    }
}

string site = "http://localhost:8080";
string secret = secrets.requireEnv("AUTH_SECRET");
let conn = db.connect("sqlite", "app.db");
conn.exec(
    "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, verified BOOLEAN NOT NULL)"
);
let users = UserRepository(conn);

func addUser(string email, string password): User {
    let user = User();
    user.email = email.lower();
    user.passwordHash = password.isEmpty() ? "" : crypt.passwordHash(password);
    user.verified = true;
    return users.save(user);
}

/* Someone to sign in as. */
if (users.findOneBy({"email": "ada@example.test"}) == null) {
    addUser("ada@example.test", "correct horse");
}

let app = gebweb.app([Pages()]);
gebweb.useViews(app, "templates");
gebweb.useSession(app, session.memorySessionStore(3600));
gebweb.useCsrf(app, {"secret": secret});
gebweb.useSignedUrls(app, {"keys": [secret]});
gebweb.useMailer(app, gebweb.memoryMailer());
let flows = gebweb.authFlows(app, Users(users), {
    "connection": conn,
    "secret": secret,
    "issuer": "Example",
});
gebweb.useAuth(app, User, [flows.authenticator()], {"loginPath": "/auth/login"});
gebweb.useAuthFlows(app, {"homePath": "/account", "views": {"login": "login.html"}});

/* GitHub sign-in, once you have set it up. */
dict<string, any> social = {};
let githubId = secrets.getEnv("GITHUB_CLIENT_ID");
if (githubId != null) {
    social["github"] = func(): any {
        return providers.github({
            "clientId": githubId,
            "clientSecret": secrets.requireEnv("GITHUB_CLIENT_SECRET"),
            "redirectUri": site + "/auth/social/github/callback",
        });
    };
}

gebweb.plugin(
    app,
    gebweb_auth.AuthPlugin({
        "providers": social,
        "relyingParty": webauthn.RelyingParty({
            "id": "localhost",
            "name": "Example",
            "origins": [site],
        }),
        "provision": func(any profile): any {
            if (profile.email == null || users.findOneBy({"email": (profile.email as string).lower()}) != null) {
                return null;
            }
            return addUser(profile.email as string, "");
        },
        "homePath": "/account",
        "accountPath": "/account",
    })
);
gebweb.serve(app, "127.0.0.1:8080");
```

## 3. Write the pages

Gebweb's own login page has no passkey or provider buttons, so this app has its own. Save it as `templates/login.html`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="csrf-token" content="{{ csrf }}">
  <title>Sign in</title>
</head>
<body>
<h1>Sign in</h1>
{% if flashes['error'] is defined %}{% for m in flashes['error'] %}<p role="alert">{{ m }}</p>{% endfor %}{% endif %}
<p role="alert" id="error">{{ error }}</p>
<form method="post" action="/auth/login">
  <input type="hidden" name="_csrf" value="{{ csrf }}">
  <label>Email <input name="email" type="email" required autocomplete="username webauthn"></label>
  <label>Password <input name="password" type="password" required autocomplete="current-password"></label>
  <button>Sign in</button>
</form>
<button id="passkey" hidden>Sign in with a passkey</button>
{% for name in authProviders %}<p><a href="/auth/social/{{ name }}">Continue with {{ name }}</a></p>{% endfor %}
<script type="module" nonce="{{ cspNonce }}">
  import { signInWithPasskey, supported } from "/auth/passkeys.js";
  const button = document.getElementById("passkey");
  button.hidden = !supported();
  const run = async (options) => {
    try {
      location.assign((await signInWithPasskey(options)).redirect);
    } catch (error) {
      /* Cancelling, or replacing the autofill request with the button, is not a failure. */
      if (!["NotAllowedError", "AbortError"].includes(error.name)) {
        document.getElementById("error").textContent = error.message;
      }
    }
  };
  button.onclick = () => run({});
  if (await window.PublicKeyCredential?.isConditionalMediationAvailable?.()) run({ autofill: true });
</script>
</body>
</html>
```

And `templates/account.html`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="csrf-token" content="{{ csrf }}">
  <title>Your account</title>
</head>
<body>
<h1>Signed in as <span id="email">{{ email }}</span></h1>
<button id="add">Add a passkey</button>
<p role="alert" id="error"></p>
<form method="post" action="/auth/logout"><input type="hidden" name="_csrf" value="{{ csrf }}"><button id="out">Sign out</button></form>
<script type="module" nonce="{{ cspNonce }}">
  import { addPasskey } from "/auth/passkeys.js";
  const message = document.getElementById("error");
  document.getElementById("add").onclick = async () => {
    try {
      await addPasskey("My passkey");
      message.textContent = "Passkey added.";
    } catch (error) {
      if (error.code === "confirm_first") location.assign("/auth/confirm");
      else message.textContent = error.message;
    }
  };
</script>
</body>
</html>
```

## 4. Run it

```sh
AUTH_SECRET=change-this-to-32-or-more-random-characters geblang src/main.gb
```

Open <http://localhost:8080>. Use that address and not `127.0.0.1`, because browsers allow passkeys only on `https` sites and on
`localhost`.

1. Sign in as `ada@example.test` with the password `correct horse`.
2. Choose "Add a passkey" and follow your browser.
3. Sign out. Sign in again with the passkey.

## 5. Add GitHub

1. At GitHub, under Settings, Developer settings, OAuth Apps, create an app. The callback address is
   `http://localhost:8080/auth/social/github/callback`.
2. Start the app again with `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` set as well.

The login page now shows "Continue with github". Someone new gets an account, if GitHub has verified their email address.

## Next

- [Sign in with a provider](02-providers.md)
- [Passkeys](03-passkeys.md)
- [Let users manage how they sign in](04-account-page.md)
