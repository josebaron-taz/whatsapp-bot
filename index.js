const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true, override: true });
const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const { providersFromEnv, createAI } = require("./ai");
const { createBot } = require("./bot");
const { loadConfig } = require("./config");
const { findRecentTexts } = require("./missed");

const providers = providersFromEnv();
if (!providers.length) {
  console.error("Add GEMINI_API_KEY or GROQ_API_KEY to .env first.");
  process.exit(1);
}
console.log(`AI: ${providers.map((p) => `${p.name} (${p.model})`).join(", then ")}`);

// Use an installed browser if there is one, else the one npm downloaded.
const executablePath = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((p) => p && fs.existsSync(p));

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: path.join(__dirname, "session") }),
  // WhatsApp Web can take minutes to load the first time on a slow connection.
  authTimeoutMs: 240000,
  puppeteer: {
    headless: true,
    // shutdown() below closes the browser itself
    handleSIGINT: false,
    handleSIGTERM: false,
    handleSIGHUP: false,
    executablePath,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  },
});

// WhatsApp renamed "_serialized" to "$1" in July 2026 and the library's own
// version of this lookup does not know that yet.
client.getContactLidAndPhone = (ids) =>
  client.pupPage.evaluate(async (ids) => {
    const text = (wid) => wid?._serialized || wid?.$1 || wid?.toString();
    return Promise.all(
      ids.map(async (id) => {
        const { lid, phone } = await window.WWebJS.enforceLidAndPnRetrieval(id);
        return { lid: text(lid), pn: text(phone) };
      })
    );
  }, ids);

const bot = createBot({ client, ask: createAI(providers), config: loadConfig() });

client.on("qr", (qr) => {
  console.log("Scan with WhatsApp > Linked devices > Link a device:");
  qrcode.generate(qr, { small: true });
});

// Between "authenticated" and "ready" the library hides its own errors and can
// hang forever, so show them, and give up after a while to get a fresh start.
const READY_MINUTES = Number(process.env.READY_TIMEOUT_MINUTES) || 6;
let ready = false;
let readyTimer = null;
client.on("authenticated", () => {
  if (ready || readyTimer) return;
  console.log(`Logged in, loading chats (can take a few minutes)...`);
  client.pupPage?.on("pageerror", (err) => {
    if (!ready) console.error(`Page error while loading: ${String(err?.message || err).slice(0, 300)}`);
  });
  readyTimer = setTimeout(
    () => shutdown(1, `Still not connected after ${READY_MINUTES} minutes, giving up. Start the bot again.`),
    READY_MINUTES * 60000
  );
});
client.on("loading_screen", (percent) => {
  if (!ready) console.log(`Loading chats: ${percent}%`);
});
const attachEventListeners = client.attachEventListeners.bind(client);
client.attachEventListeners = async () => {
  try {
    await attachEventListeners();
  } catch (err) {
    shutdown(1, `Could not listen for messages: ${err.message}. Start the bot again.`);
    throw err;
  }
};
client.on("ready", () => {
  clearTimeout(readyTimer);
  if (ready) return;
  ready = true;
  console.log(`Linked to WhatsApp number: ${client.info?.wid?.user || "unknown"}`);
  console.log("WhatsApp connected. Bot is running.");

  const since = Math.floor(Date.now() / 1000);
  let lastError = null;
  let busy = false;
  setInterval(async () => {
    if (busy || closing) return;
    busy = true;
    try {
      const recent = Math.max(since, Math.floor(Date.now() / 1000) - 540);
      for (const msg of await client.pupPage.evaluate(findRecentTexts, recent)) await bot.handle(msg);
      lastError = null;
    } catch (err) {
      if (err.message !== lastError && !closing) console.error(`Backup check failed: ${err.message}`);
      lastError = err.message;
    } finally {
      busy = false;
    }
  }, 3000).unref();
});
// message_create also fires for messages you send, which "message" does not.
client.on("message_create", bot.handle);
const kind = (msg) => (/@(c\.us|lid)$/.test(msg.from) && !msg.isStatus ? "personal" : "group or status");
client.on("message_ciphertext", (msg) => console.log(`A ${kind(msg)} message arrived locked, waiting for WhatsApp to unlock it...`));
client.on("message_ciphertext_failed", (msg) => console.error(`A ${kind(msg)} message is still locked after 15 seconds.`));

let closing = false;
let loggedOut = false;
async function shutdown(code, why) {
  if (closing) return;
  closing = true;
  console.log(why);
  bot.cancelAll();
  setTimeout(() => process.exit(code), 10000).unref();
  await client.destroy().catch(() => {});
  // A logged-out login is useless; remove it fully so the next start shows a QR code.
  if (loggedOut) fs.rmSync(path.join(__dirname, "session"), { recursive: true, force: true });
  process.exit(code);
}

// Exit with an error so pm2 starts a clean copy.
client.on("auth_failure", (m) => shutdown(1, `Login failed: ${m}`));
client.on("disconnected", (reason) => {
  loggedOut = reason === "LOGOUT";
  shutdown(1, `Disconnected: ${reason}`);
});
process.on("SIGINT", () => shutdown(0, "Stopping..."));
process.on("SIGTERM", () => shutdown(0, "Stopping..."));

console.log("Starting...");
client.initialize().catch((err) => shutdown(1, `Could not start: ${err.message}`));
