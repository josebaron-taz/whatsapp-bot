const { test } = require("node:test");
const assert = require("node:assert/strict");
const { findRecentTexts } = require("../missed");

const run = (models, since = 100) => {
  global.window = { require: () => ({ Msg: { getModelsArray: () => models } }) };
  return findRecentTexts(since).map((m) => m.id._serialized);
};
const m = (id, remote, t, extra = {}) => ({ id: { $1: id, remote: { $1: remote }, fromMe: false }, t, type: "chat", body: "x", ...extra });

test("finds only recent, unanswered personal texts, with old or new id fields", () => {
  const mine = m("mine", "3@c.us", 160); mine.id.fromMe = true;
  assert.deepEqual(run([
    m("phone", "1@c.us", 150), m("lid", "2@lid", 150),
    { ...m("x", "x", 150), id: { _serialized: "old", remote: { _serialized: "4@c.us" } } },
    m("before", "1@c.us", 50), m("group", "1@g.us", 150), m("status", "status@broadcast", 150),
    m("locked", "1@c.us", 150, { type: "ciphertext" }), m("answered", "3@c.us", 150), mine,
  ]), ["phone", "lid", "old"]);
});
