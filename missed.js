// Safety net. The library announces new messages through events, but silently
// drops some. This runs inside the WhatsApp page and lists recent personal
// texts straight from its message store; the bot ignores ones it already saw.
function findRecentTexts(since) {
  const text = (id) => (typeof id === "string" ? id : id?._serialized || id?.$1 || String(id));
  const personal = (id) => /@(c\.us|lid)$/.test(id);
  const found = [];
  const lastMine = {};
  const all = window.require("WAWebCollections").Msg.getModelsArray();
  for (const m of all) {
    if (!(m.t >= since)) continue;
    const chat = text(m.id?.remote);
    if (!personal(chat)) continue;
    if (m.id.fromMe) lastMine[chat] = Math.max(lastMine[chat] || 0, m.t);
    else if (m.type === "chat") found.push({ m, chat });
  }
  // If you (or the bot) already wrote after it, it is dealt with.
  return found
    .filter(({ m, chat }) => !(lastMine[chat] >= m.t))
    .map(({ m, chat }) => ({
      id: { _serialized: text(m.id), remote: chat },
      from: chat,
      fromMe: false,
      type: m.type,
      body: m.body,
      timestamp: m.t,
      isStatus: Boolean(m.isStatusV3),
      broadcast: Boolean(m.broadcast),
    }));
}

module.exports = { findRecentTexts };
