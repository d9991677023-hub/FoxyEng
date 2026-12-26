# FoxyEng Telegram Bot Worker (Cloudflare Workers + KV)

Ультралёгкий бесплатный воркер для гибридной интеграции **FoxyEng Telegram Mini App** и Telegram-бота без внешних runtime-зависимостей (только нативный `fetch`, `URLSearchParams` и Web Crypto API).

## Возможности
- **Верификация `X-Telegram-Init-Data`**: криптографическая проверка `HMAC-SHA256` по спецификации Telegram с защитой от повторов (`auth_date <= 24 ч`).
- **Синхронизация стрика и настроек**: `POST /api/tg/sync` и `POST /api/tg/test` обновляют статус пользователя в KV и шлют тестовые сообщения.
- **Команды бота и мини-квиз (`/webhook`)**:
  - `/start` — приветствие с кнопкой запуска Mini App (`web_app`) и быстрым вопросом;
  - `/quiz` — 15 контрастных вопросов A2–B2 с инлайн-кнопками и разбором на русском;
  - `/pause` и `/resume` — мгновенная пауза и возобновление напоминаний прямо из чата.
- **Cron-эскалация (`*/30 * * * *`)**: умные напоминания в стиле Duolingo (`gentle` / `duolingo` / `drama`) с учётом часового пояса, тихих часов и автоматическим отключением при `403 Forbidden`.

## Деплой за 5 шагов

### Шаг 1. Создай бота через `@BotFather`
1. Открой `@BotFather` в Telegram → `/newbot` → задай имя и `@username` бота, сохрани **`BOT_TOKEN`**.
2. Там же настрой кнопку меню или Mini App командой `/newapp` (или `/setmenubutton`), указав URL вашего GitHub Pages (например `https://<user>.github.io/FoxyEng/`).

### Шаг 2. Установи dev-инструменты и создай KV-хранилище
```bash
cd tg-bot-worker
npm ci
npx wrangler login
npx wrangler kv namespace create FOXY_TG_KV
```
Скопируй полученный `id` в `tg-bot-worker/wrangler.toml` (`[[kv_namespaces]] -> id`) и проверь `ALLOWED_ORIGIN` и `APP_URL`.

### Шаг 3. Задай секреты `BOT_TOKEN` и `WEBHOOK_SECRET`
Сгенерируй случайный `WEBHOOK_SECRET` (например, `openssl rand -hex 24`) и сохрани оба секрета в Cloudflare:
```bash
npx wrangler secret put BOT_TOKEN
npx wrangler secret put WEBHOOK_SECRET
```

### Шаг 4. Задеплой воркер
```bash
npm run deploy
```
Проверь, что воркер отвечает:
```bash
curl https://<your-tg-worker>.workers.dev/api/health
# -> {"ok":true}
```

### Шаг 5. Зарегистрируй webhook и добавь секрет в GitHub Actions
Подставь свои `<BOT_TOKEN>`, `<your-tg-worker>` и `<WEBHOOK_SECRET>`:
```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<your-tg-worker>.workers.dev/webhook","secret_token":"<WEBHOOK_SECRET>"}'
```
Затем в репозитории GitHub открой **Settings → Secrets and variables → Actions → New repository secret** и добавь:
- `VITE_TG_BOT_API_URL` = `https://<your-tg-worker>.workers.dev` (без завершающего `/`).

После перезапуска workflow **CI & Deploy GitHub Pages** Mini App начнёт автоматически синхронизировать стрик и настройки напоминаний с ботом.
