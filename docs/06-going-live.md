# Going live

- [ ] **Use `https`.** Cookies are then marked `Secure` and tied to your exact host. Behind a proxy, tell Gebweb which proxies to trust, or
  it will think requests are not secure.
- [ ] **Set the real domain** in `relyingParty` and in every `redirectUri`, and register those addresses with the providers.
- [ ] **Keep secrets out of the code:** client secrets, and the secret for `gebweb.authFlows`.
- [ ] **Share sessions** if you run more than one server. `memorySessionStore` works for one only.
- [ ] **Send real email.** Users need it to verify addresses and reset passwords. Use `onMethodChange` to tell them about changes.
- [ ] **Return null from `findById` for disabled users.**
- [ ] **Call `plugin.forgetUser`** when you delete a user.
- [ ] **Show users their sign-in methods,** so that they can spot one they do not recognise.
- [ ] **Try each provider,** and passkeys on a phone and a laptop, before you announce it.

Requests to sign in are limited by Gebweb's auth rate limit, and unfinished sign-ins work once, in the browser that started them.

## Report a vulnerability

Please do not open a public issue. Use "Report a vulnerability" on the repository's Security tab.
