# FoxyEng Push Worker (Cloudflare Workers + KV)

Изолированный бесплатный воркер для отправки нативных Web Push-уведомлений в стиле Duolingo (Apple APNs iOS 16.4+ PWA и Chrome FCM) с шифрованием RFC 8291 (`aes128gcm`) через `@block65/webcrypto-web-push`.

## Деплой за 5 шагов

### Шаг 1. Установи зависимости и войди в Cloudflare
```bash
cd push-worker
npm ci
npx wrangler login
```

### Шаг 2. Создай KV-хранилище и пропиши `id`
```bash
npx wrangler kv namespace create FOXY_PUSH_KV
```
Скопируй полученный `id` в `push-worker/wrangler.toml` (`[[kv_namespaces]] -> id`) и при необходимости обнови `ALLOWED_ORIGIN` (origin твоего GitHub Pages без завершающего `/`, например `https://<user>.github.io`).

### Шаг 3. Сгенерируй VAPID-ключи
```bash
npx web-push generate-vapid-keys
```
Команда выведет `Public Key` и `Private Key` (оба в формате Base64URL).

### Шаг 4. Сохрани секреты в Cloudflare и задеплой воркер
```bash
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put VAPID_SUBJECT
# Пример для VAPID_SUBJECT: mailto:you@example.com

npm run deploy
```
После деплоя проверь health-эндпоинт:
```bash
curl https://<your-worker>.workers.dev/api/health
# -> {"ok":true}
```

### Шаг 5. Добавь 2 секрета в GitHub Actions репозитория FoxyEng
Открой **Settings → Secrets and variables → Actions → New repository secret** и добавь ровно два секрета:

| GitHub Secret | Значение |
| --- | --- |
| `VITE_PUSH_SERVER_URL` | URL задеплоенного воркера без завершающего `/` (например, `https://foxyeng-push-worker.<subdomain>.workers.dev`) |
| `VITE_VAPID_PUBLIC_KEY` | Публичный VAPID-ключ из шага 3 (тот же, что `VAPID_PUBLIC_KEY` в воркере) |

После повторного запуска workflow **CI & Deploy GitHub Pages** переключатель **«Напоминания лисички (Push)»** автоматически активируется в настройках FoxyEng.

## Эндпоинты API
- `GET /api/health` — проверка доступности (`{ "ok": true }`).
- `POST /api/subscribe` — сохранение подписки (`PushSubscriptionJSON`) и расписания по `clientId`.
- `POST /api/sync` — тихое обновление прогресса (`completedDate`, `streak`, `dueCount`, `weakTopic`, `tzOffsetMinutes`, настройки эскалации).
- `POST /api/unsubscribe` — удаление подписки из KV.
- `POST /api/test` — немедленная отправка тестового пуша «Лисичка на связи! Уведомления работают 🦊».
- `scheduled` (`*/30 * * * *`) — периодическая проверка ступеней эскалации с учётом часового пояса, тихих часов и автоматической очисткой протухших подписок (`404`/`410`).
