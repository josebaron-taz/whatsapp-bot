# WhatsApp auto-reply bot (Chrome version)

Answers your personal WhatsApp texts with a free AI (Gemini, with Groq as backup). Ignores groups,
status posts, channels and media.

> **Older version.** This one drives WhatsApp Web in a headless Chrome through
> [whatsapp-web.js](https://github.com/wwebjs/whatsapp-web.js). It was far too slow on a server with
> 1 GB of memory. The newer `whatsapp-bot-lite` needs no browser and has more features,
> such as web search and a lasting `/off`.
>
> **Unofficial.** Not made or approved by WhatsApp. Automated accounts can be banned. Use it at your
> own risk, and not for spam.
>
> **Privacy.** Messages the bot answers are sent to the AI provider, and free tiers may use them to
> improve their products. Do not use it for confidential conversations.

## Start it

Needs Node 18 or newer and Google Chrome or Chromium.

1. `git clone` this repository, open its folder and run `PUPPETEER_SKIP_DOWNLOAD=1 npm ci`.
   Do not run `npm audit fix --force`: it installs a very old whatsapp-web.js that does not work.
2. `cp .env.example .env`, then put a free key from https://aistudio.google.com/apikey in `.env` as
   `GEMINI_API_KEY`. Optional backup: a key from https://console.groq.com/keys as `GROQ_API_KEY`.
3. `npm run check-ai` tests the keys.
4. `npm start`, then scan the QR code: WhatsApp > Linked devices > Link a device.

`session/` holds your WhatsApp login and `.env` holds your keys. Never share or commit either one.

## Commands

| Where you type it | Command | What happens |
| --- | --- | --- |
| Your "Message yourself" chat, or from `OWNER_NUMBER` | `stop` | Whole bot stops for 10 minutes |
| same | `/pause` | Whole bot stops until `/resume` |
| same | `/resume` | Bot runs again everywhere |
| same | `/clear`, `/test` | Forget all chats, check the bot is alive |
| Inside someone's chat | `/stop` | Bot stops in that chat for 10 minutes (they can see the message) |
| Inside someone's chat | `/resume` | Bot runs again in that chat |
| The other person sends | `stop` | Bot stops for them for 10 minutes |

If you answer someone yourself, the bot drops the reply it was about to send.

## Timing

- You are away: replies after 1 second plus the time the AI needs.
- You sent any message in the last 10 minutes: waits 10 minutes, in case you answer.

Change these, and the people to ignore, in `.env`. Restart the bot afterwards.

## Keep it running on a server

    sudo npm install -g pm2
    pm2 start index.js --name whatsapp-bot
    pm2 save
    pm2 startup

Run it in one place at a time.
