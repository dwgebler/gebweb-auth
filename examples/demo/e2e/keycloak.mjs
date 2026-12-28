// Provider sign-in, linking and back-channel logout, against a real Keycloak. Run it with `make interop`.
// Usage: node e2e/keycloak.mjs keycloak-url host-address port:response_mode ...
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url)("playwright");
const [keycloak, host, ...apps] = process.argv.slice(2);
const realm = "gebweb-auth-interop";
const password = "correct horse battery";

async function admin(method, path, body) {
  const login = await fetch(`${keycloak}/realms/master/protocol/openid-connect/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "password", client_id: "admin-cli", username: "admin", password: "admin" }),
  });
  const { access_token } = await login.json();
  const reply = await fetch(`${keycloak}/admin/realms${path}`, {
    method,
    headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  assert.ok(reply.ok, `${method} ${path}: ${reply.status}`);
  const text = await reply.text();
  return text ? JSON.parse(text) : null;
}

const user = (name) => ({
  username: name, email: `${name}@example.test`, emailVerified: true, firstName: name, lastName: "Test", enabled: true,
  credentials: [{ type: "password", value: password, temporary: false }],
});
await admin("POST", "", { realm, enabled: true, sslRequired: "none" });
const browser = await chromium.launch();
try {
  for (const name of ["bob", "carol"]) await admin("POST", `/${realm}/users`, user(name));
  for (const app of apps) {
    const [port, mode] = app.split(":");
    await admin("POST", `/${realm}/clients`, {
      clientId: `demo-${port}`, secret: "demo-secret", redirectUris: [`http://localhost:${port}/auth/social/sso/callback`],
      attributes: { "backchannel.logout.url": `http://${host}:${port}/auth/social/sso/backchannel-logout`, "backchannel.logout.session.required": "true" },
    });
    const site = `http://localhost:${port}`;
    const signInAtKeycloak = async (page, name) => {
      await page.fill("#username", name);
      await page.fill("#password", password);
      await page.click("#kc-login");
    };

    // A new user.
    const first = await (await browser.newContext()).newPage();
    await first.goto(`${site}/auth/login`);
    await first.click("text=Continue with sso");
    await signInAtKeycloak(first, "bob");
    await first.waitForURL(`${site}/account`);
    assert.equal(await first.textContent("#email"), "bob@example.test");
    console.log(`${mode}: created an account`);

    // Linking keeps the session the user started with.
    const second = await (await browser.newContext()).newPage();
    await second.goto(`${site}/auth/login`);
    await second.fill("[name=email]", "ada@example.test");
    await second.fill("[name=password]", "correct horse");
    await second.click("form button");
    await second.waitForURL(`${site}/account`);
    await second.click("text=Link sso");
    await signInAtKeycloak(second, "carol");
    await second.waitForURL(`${site}/account`);
    assert.equal(await second.textContent("#email"), "ada@example.test");
    const methods = await second.evaluate(async () => (await fetch("/auth/methods")).json());
    assert.deepEqual(methods.identities.map((one) => one.label), ["carol@example.test"]);
    console.log(`${mode}: linked to a signed-in user`);

    // The linked account now signs in, without asking again.
    await second.click("#out");
    await second.goto(`${site}/auth/login`);
    await second.click("text=Continue with sso");
    await second.waitForURL(`${site}/account`);
    assert.equal(await second.textContent("#email"), "ada@example.test");
    console.log(`${mode}: signed in with the linked account`);

    // Ending the session at Keycloak ends it here, for that user only.
    const [carol] = await admin("GET", `/${realm}/users?username=carol`);
    await admin("POST", `/${realm}/users/${carol.id}/logout`);
    const status = (page) => page.evaluate(async () => (await fetch("/auth/methods")).status);
    assert.equal(await status(second), 401);
    assert.equal(await status(first), 200);
    console.log(`${mode}: signed out by Keycloak`);

    // An answer nobody asked for changes nothing.
    await first.goto(`${site}/auth/social/sso/callback?state=x&code=y`);
    assert.equal(await status(first), 200);
    console.log(`${mode}: ignored a forged callback`);
  }
} finally {
  await browser.close();
  await admin("DELETE", `/${realm}`);
}
