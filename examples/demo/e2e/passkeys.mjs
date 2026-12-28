// Real passkey ceremonies in Chromium, using its virtual authenticator.
// Usage: node e2e/passkeys.mjs [http://localhost:8080]
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url)("playwright");
const site = process.argv[2] || "http://localhost:8080";
const browser = await chromium.launch();

async function session(options, credential) {
  const page = await (await browser.newContext()).newPage();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, ...options },
  });
  if (credential) await cdp.send("WebAuthn.addCredential", { authenticatorId, credential });
  return { page, cdp, authenticatorId };
}

try {
  const { page, cdp, authenticatorId } = await session({});
  await page.goto(`${site}/auth/login`);
  await page.fill("[name=email]", "ada@example.test");
  await page.fill("[name=password]", "correct horse");
  await page.click("form button");
  await page.waitForURL(`${site}/account`);

  // The first change asks for the password again.
  await page.click("#add");
  await page.waitForURL(`${site}/auth/confirm`);
  await page.fill("[name=password]", "correct horse");
  await page.click("form button");
  await page.waitForURL(`${site}/account`);
  console.log("confirmed with the password");
  await page.click("#add");
  await page.waitForSelector("#passkeys li");
  const { credentials } = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  assert.equal(credentials.length, 1);
  console.log("registered a passkey");

  // The same device cannot be registered twice.
  await page.click("#add");
  await page.waitForFunction(() => document.getElementById("error").textContent !== "");
  assert.equal(await page.locator("#passkeys li").count(), 1);
  console.log("refused the same device twice");

  // Autofill, in a browser with no session.
  const auto = await session({}, credentials[0]);
  await auto.page.goto(`${site}/auth/login`);
  await auto.page.waitForURL(`${site}/account`);
  assert.equal(await auto.page.textContent("#email"), "ada@example.test");
  console.log("signed in by autofill");

  // The button replaces a waiting autofill request.
  const manual = await session({ automaticPresenceSimulation: false }, credentials[0]);
  await manual.page.goto(`${site}/auth/login`);
  await manual.page.waitForTimeout(500);
  await manual.cdp.send("WebAuthn.setAutomaticPresenceSimulation", { authenticatorId: manual.authenticatorId, enabled: true });
  await manual.page.click("#passkey");
  await manual.page.waitForURL(`${site}/account`);
  console.log("signed in with the button");

  // The confirmation page takes a passkey as well.
  await manual.page.goto(`${site}/auth/confirm`);
  await manual.page.click("#passkey");
  await manual.page.waitForURL(`${site}/account`);
  console.log("confirmed with a passkey");

  // A login page left open renews its autofill request before it expires.
  const idle = await session({ automaticPresenceSimulation: false }, credentials[0]);
  const optionsReply = () => idle.page.waitForResponse((r) => r.url().endsWith("/auth/passkeys/login/options"));
  await idle.page.clock.install();
  const first = optionsReply();
  await idle.page.goto(`${site}/auth/login`);
  await first;
  await idle.page.waitForTimeout(500);
  const second = optionsReply();
  await idle.page.clock.fastForward(241_000);
  await second;
  await idle.page.waitForTimeout(500);
  await idle.cdp.send("WebAuthn.setAutomaticPresenceSimulation", { authenticatorId: idle.authenticatorId, enabled: true });
  await idle.page.click("#passkey");
  await idle.page.waitForURL(`${site}/account`);
  console.log("renewed a waiting autofill request");

  // A passkey the site does not know.
  const other = await session({}, { ...credentials[0], credentialId: Buffer.from("unknown-credential").toString("base64") });
  await other.page.goto(`${site}/auth/login`);
  await other.page.waitForFunction(() => document.getElementById("error").textContent !== "");
  assert.equal(await other.page.textContent("#error"), "That passkey is not registered here.");
  console.log("refused an unknown passkey");
} finally {
  await browser.close();
}
