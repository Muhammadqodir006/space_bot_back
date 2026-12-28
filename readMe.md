# AstroScope Bot 🚀

A multilingual Telegram bot that delivers daily space content: NASA's Astronomy Picture of the Day, Moon phases, meteor shower reminders, and a browsable archive of NASA images with translated descriptions.

Built as a real product for real users: it is deployed on Railway, has an admin toolkit, usage analytics, and a feedback loop.

> **Try it:** [@astroiScope_bot](https://t.me/astroiScope_bot) on Telegram

<!-- Add screenshots here: docs/apod.png, docs/discover.png, docs/moon.png -->

## Features

- 🌌 **Picture of the day (APOD)**: today's NASA picture or any date since 1995 (`/apod 2024-05-12`), with the explanation translated to the user's language
- 🔭 **Discover**: browse NASA's image library by category (planets, exoplanets, galaxies, stars, nebulae, black holes, comets, JWST & Hubble), one image at a time with a short description
- 🔍 **Search**: free-text search in Uzbek, Russian or English; queries are translated to English automatically
- 🌙 **Moon**: current phase, illumination, moonrise/moonset (Tashkent), next full and new moon
- 🌠 **Meteor showers**: calendar of the next peaks, plus automatic reminders 3 days before and on the peak day, with a note about how bright the Moon will be
- 🌐 **Three languages**: Uzbek, Russian and English (UI, content and scheduled messages)
- 📬 **Scheduled broadcasts**: daily APOD and meteor reminders, weekly Moon digest
- 💬 **In-bot feedback** and a built-in usage log
- 🛠 **Admin tools**: manual job runs, usage statistics, latest feedback

## Commands

| Command | Description |
| --- | --- |
| `/start` | Start the bot, set up the menu |
| `/apod [YYYY-MM-DD]` | Picture of the day (optionally for a date) |
| `/search <query>` | Search the NASA image library |
| `/discover` | Browse by category |
| `/moon` | Moon phase and rise/set times |
| `/meteor` | Meteor shower calendar |
| `/settings` | Choose which topics to receive |
| `/lang` | Change language (uz / ru / en) |
| `/feedback` | Send feedback to the author |
| `/help` | List of commands |

Admin only:

| Command | Description |
| --- | --- |
| `/run <apod\|meteor\|moon> [me]` | Run a broadcast job now (`me` sends only to yourself, for testing) |
| `/usage` | Active users and action counts for the last 7 days |
| `/feedbacks` | Latest 10 feedback messages |

## Tech stack

- **Runtime:** Node.js, TypeScript, Express
- **Bot framework:** [grammY](https://grammy.dev/) (long polling)
- **Database:** PostgreSQL with [Prisma](https://www.prisma.io/)
- **Scheduling:** node-cron (timezone `Asia/Tashkent`)
- **Translation:** Groq (`openai/gpt-oss-120b`) with Gemini as a fallback, results cached in Postgres
- **Astronomy:** [SunCalc](https://github.com/mourner/suncalc) for Moon calculations
- **Validation:** zod
- **Hosting:** Railway

## Data sources

- NASA Astronomy Picture of the Day (`science.nasa.gov/wp-json/wp/v2/apod-basic`)
- NASA Image and Video Library (`images-api.nasa.gov`)

## Architecture

```
Telegram ──► grammY bot ──► services ──► PostgreSQL (Prisma)
                 │              │
                 │              ├── NASA APOD / Image Library
                 │              └── Groq → Gemini (translation, cached)
                 │
node-cron ──► jobs ──► broadcastService ──► Telegram
Express ────► /api/health, /api/feed (for a future Mini App)
```

### Project structure

```
prisma/
  schema.prisma
  migrations/
src/
  bot/
    index.ts          # handlers, menus, callbacks
    commands.ts       # command menu and bot descriptions (per language)
  config/
    env.ts            # environment validation (zod)
    i18n.ts           # UI strings: uz / ru / en
    topics.ts         # subscription topics
  cron/
    index.ts          # scheduled jobs and the /run admin command
  db/
    prisma.ts
  routes/
    health.ts
    feed.ts
  services/
    apodService.ts
    nasaService.ts
    imageLibraryService.ts
    discoverService.ts
    translationService.ts
    moonService.ts
    meteorService.ts
    broadcastService.ts
    subscriptionService.ts
    userService.ts
    usageService.ts
  index.ts
```

### Data model

`User`, `Subscription`, `ApodCache`, `TranslationCache`, `NotifiedEvent`, `Favorite`, `Feedback`, `UsageLog`. PostgreSQL tables double as the cache layer, so no Redis is needed at this scale.

## Design decisions

- **Translate once, serve many.** Text is translated by an LLM only when someone views it, and the result is stored in `TranslationCache` (keyed by a hash of language + text). Concurrent requests for the same APOD share a single in-flight promise.
- **Resilient NASA integration.** The bot rejects placeholder responses, falls back to yesterday's picture, then to the latest good row in the database, and finally to a random archive image.
- **Safe broadcasting.** Messages go out in batches of 10 with a short pause to respect Telegram's rate limits. A `403` marks the user as blocked, a `429` waits for `retry_after`, and each send is retried. `NotifiedEvent` has a unique constraint so a daily picture or meteor reminder is never sent twice.
- **Fast repeat sends.** The first APOD send stores Telegram's `file_id`, which is reused for all other recipients.
- **Images are downloaded and re-uploaded** instead of passed by URL, which avoids Telegram's `WEBPAGE_CURL_FAILED` errors.
- **Language per user.** Stored on the user, cached in memory; broadcast texts are built once per language, not once per user.

## Getting started

### Requirements

- Node.js 20+
- PostgreSQL 14+
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- A free [Groq](https://console.groq.com/) API key (a [Gemini](https://aistudio.google.com/) key is optional, used as a fallback)

### Setup

```bash
git clone https://github.com/Muhammadqodir006/space_bot_back.git
cd <repo-name>
npm install
cp .env.example .env     # then fill in the values
npx prisma migrate dev
npm run dev
```

Use a separate bot token (a second bot from BotFather) for local development, so it never conflicts with the production bot.

### Environment variables

| Variable | Description |
| --- | --- |
| `PORT` | HTTP port for the Express server |
| `NODE_ENV` | `development` or `production` |
| `DATABASE_URL` | PostgreSQL connection string |
| `BOT_TOKEN` | Telegram bot token |
| `ADMIN_IDS` | Comma-separated Telegram user IDs with admin rights |
| `NASA_API_KEY` | api.nasa.gov key (the current APOD and image library endpoints do not require it) |
| `GROQ_API_KEY` | Groq API key |
| `GROQ_MODEL` | e.g. `openai/gpt-oss-120b` |
| `GEMINI_API_KEY` | Optional fallback provider |
| `GEMINI_MODEL` | Optional fallback model |
| `TZ` | `Asia/Tashkent` |

### Deployment (Railway)

1. Create a PostgreSQL database and a service from this repository.
2. Add the environment variables above (use the **production** bot token).
3. Make sure the start command applies migrations before launching the app, for example `npx prisma migrate deploy && npm start`.
4. Run only **one** instance per bot token. Two instances polling the same token cause `409 Conflict` and duplicate broadcasts.

## Roadmap

- [ ] Tonight's sky (`/sky`): visible planets and bright stars computed with `astronomy-engine`
- [ ] City selection (13 regions of Uzbekistan) for local sunrise, moonrise and planet times
- [ ] Space weather: near-Earth asteroids (NeoWs) and solar activity (DONKI) as one informational message
- [ ] Birthday cosmos: the sky on the user's birth date
- [ ] Favorites
- [ ] Telegram Mini App (Next.js) with an Instagram-style image feed
- [ ] Webhook mode instead of long polling
- [ ] Admin `/stats` and `/broadcast`

## Acknowledgements

Images and data are provided by NASA. This project is not affiliated with or endorsed by NASA.