// Uses the library's real Message class, so the fields match what WhatsApp gives us.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Message } = require("whatsapp-web.js");
const { createBot } = require("../bot");

const ME = "100@c.us", ANN = "200@c.us", LID = "555@lid", GROUP = "120363@g.us";
const STATUS = "status@broadcast";

async function repliesTo(data) {
  const sent = [];
  const client = {
    info: { wid: { _serialized: ME } },
    getContactLidAndPhone: async () => [{ pn: ANN }],
    sendMessage: async (to) => { sent.push(to); return {}; },
  };
  const bot = createBot({
    client, ask: async () => "reply", log: { log() {}, error() {} },
    config: { ownerName: "B", ownerId: null, ignore: new Set(), timezone: "Africa/Accra", replyMs: 5, onlineMs: 0, stopMs: 1000 },
  });
  await bot.handle(new Message(client, {
    type: "chat", body: data.body || "hello", t: Math.floor(Date.now() / 1000), to: ME, links: [], mentionedJidList: [], groupMentions: [],
    ...data, id: { fromMe: false, id: "X", _serialized: "X", ...data.id },
  }));
  await new Promise((r) => setTimeout(r, 30));
  return sent;
}

test("personal texts are answered (phone id and lid)", async () => {
  assert.deepEqual(await repliesTo({ from: ANN, id: { remote: ANN } }), [ANN]);
  assert.deepEqual(await repliesTo({ from: LID, id: { remote: LID } }), [LID]);
});

const silent = {
  "status, from status@broadcast": { from: STATUS, author: ANN, id: { remote: STATUS } },
  "status carrying the poster's phone id": { from: ANN, id: { remote: STATUS } },
  "status carrying the poster's lid": { from: LID, isStatusV3: true, id: { remote: STATUS } },
  "status with remote as an object": { from: ANN, id: { remote: { _serialized: STATUS } } },
  "group text": { from: GROUP, author: ANN, id: { remote: GROUP } },
  "group text carrying the sender's id": { from: ANN, author: ANN, id: { remote: GROUP } },
  "group text saying stop": { from: GROUP, author: ANN, body: "stop", id: { remote: GROUP } },
  "your own status": { from: ME, to: STATUS, id: { remote: STATUS, fromMe: true } },
  "your own group text saying stop": { from: ME, to: GROUP, body: "stop", id: { remote: GROUP, fromMe: true } },
  "channel": { from: "1@newsletter", id: { remote: "1@newsletter" } },
  "broadcast list": { from: ANN, broadcast: true, id: { remote: "9@broadcast" } },
};
for (const [name, data] of Object.entries(silent)) {
  test(`no reply: ${name}`, async () => assert.deepEqual(await repliesTo(data), []));
}
