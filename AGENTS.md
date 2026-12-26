# AGENTS.md — Инженерные правила FoxyEng

Этот документ фиксирует архитектурные границы, контракты и критерии качества для разработчиков и ИИ-агентов, работающих с репозиторием **FoxyEng**.

## 1. Назначение и принципы продукта
- **FoxyEng** — offline-first PWA для ежедневного изучения английского с упором на грамматику, контраст времён, активный дрилл, контекстные мини-диалоги, неправильные глаголы, аналитику FSRS и свободное письмо.
- **100% client-side / offline-first:** никаких обязательных бэкенд-сервисов; статика, ленивые чанки JSON-паков, `.webp`-маскот и PNG/SVG-иконки кэшируются через кастомный Service Worker `src/sw.ts` (`vite-plugin-pwa`, `strategies: 'injectManifest'`), опциональные MP3-файлы — через `CacheFirst` (`foxyeng-audio-v1`), а скрипт Telegram WebApp SDK — через `NetworkFirst` (`networkTimeoutSeconds: 2`, `foxyeng-tg-sdk-v1`). Опциональные нативные Web Push-напоминания обслуживаются изолированным Cloudflare Worker в `push-worker/` (`VITE_PUSH_SERVER_URL`, `VITE_VAPID_PUBLIC_KEY`), а опциональная гибридная интеграция Telegram Mini App + бота — изолированным Cloudflare Worker в `tg-bot-worker/` (`VITE_TG_BOT_API_URL`).
- **Mobile-first (iOS Safari PWA & Telegram Mini App):** управление одной рукой (нижняя навигация — не более 5 иконок для 375 px, крупные tap targets ≥ 44 px), корректные safe-area отступы (`--app-safe-top` / `--app-safe-bottom` поверх `env(safe-area-inset-*)`), светлая и тёмная темы, регулярный экспорт/импорт JSON-бэкапа (напоминание раз в 7 дней) и облачный бэкап в `Telegram.WebApp.CloudStorage`.

## 2. Технологический стек
- Vite + React 19 + TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, алиас `@/*` → `./src/*`, отдельный `tsconfig.sw.json` для `src/sw.ts` с `lib: WebWorker`).
- Tailwind CSS v4 (`@tailwindcss/vite`, `@theme inline`, переключение темы через `.dark` / `@custom-variant dark (&:is(.dark *));`) + **coss/ui** (`src/components/ui/`, **Base UI** `@base-ui/react`, `clsx`, `tailwind-merge`, `class-variance-authority`) + `lucide-react` (никаких тяжёлых библиотек графиков — только чистый адаптивный SVG).
- Хранение: `dexie` (IndexedDB v2 с таблицей `writingEntries`). Состояние UI и сессии: `zustand`.
- Интервальные повторения и `retrievability`: `ts-fsrs`.
- Валидация контента, бэкапов и ответов LLM: `zod`.
- Тесты: `vitest` + `fake-indexeddb`.
- Генерация растровых PNG-иконок и оптимизация 3D-маскота: `sharp` (`scripts/generate-icons.mjs`, `scripts/optimize-mascot.mjs`).
- Предгенерация офлайн-MP3: `scripts/generate-audio.mjs` (Edge TTS CLI, `--dry-run`, `--only-missing`, `--accent`).
- Опциональный Push-воркер (`push-worker/`): изолированный проект Cloudflare Workers + KV (`FOXY_PUSH_KV`) + `@block65/webcrypto-web-push` v2 (RFC 8291 `aes128gcm`, совместим с Apple APNs и Chrome FCM).
- Опциональный Telegram Bot-воркер (`tg-bot-worker/`): изолированный проект Cloudflare Workers + KV (`FOXY_TG_KV`) с нулём внешних runtime-зависимостей (нативный `fetch` + Web Crypto API для проверки `X-Telegram-Init-Data` по `HMAC-SHA256`, вебхук бота с квизом A2–B2 и cron-эскалация).

## 3. Архитектурные границы (строгие правила)
1. **UI-слой (`src/components/ui/**` и `src/features/**`):**
   - Все базовые примитивы (кнопки, карточки, поля, бейджи, табы, переключатели, прогресс, `Select`, `Dialog`, `Sheet`, `Collapsible`, `Alert`, `Separator`) берутся из `src/components/ui/` (реестр `@coss` в `components.json`, **только Base UI**).
   - **Запрещено добавлять `@radix-ui/*`.** Композиция элементов в Base UI выполняется через проп `render` (а не `asChild`).
   - **`src/features/**` НЕ импортирует напрямую `dexie` или `ts-fsrs`.** Вся работа с БД, FSRS-планировщиком, аналитикой, проверкой ответов, письмом, экспортом, уведомлениями, Telegram-адаптерами и тренажёром глаголов идёт исключительно через `src/core/**` и `src/store/useAppStore.ts`. Запрещены прямые обращения к `db` (`FoxyEngDatabase`) из React-компонентов.
   - В UI «Настроек» (`src/features/settings/NotificationsSection.tsx`) **запрещены технические поля ввода URL воркеров, токенов и VAPID-ключей** — конфигурация приходит только из переменных сборки (`VITE_PUSH_SERVER_URL`, `VITE_VAPID_PUBLIC_KEY`, `VITE_TG_BOT_API_URL`).
2. **`src/content/**` (слой данных и контрактов)** содержит:
   - строгие Zod-схемы (`schemas.ts`);
   - легковесный реестр с ленивыми `import()` (`registry.ts`);
   - асинхронный загрузчик с кэшем и проверкой ссылочной целостности (`loader.ts`);
   - JSON-паки (`packs/*.json`).
3. **`src/core/**` (доменная логика)** не зависит от React-компонентов и UI-стилей:
   - `core/db/` — схема Dexie v2 (`cards`, `reviewLogs`, `settings`, `dailyStats`, `writingEntries`), `computeStreakWithFreeze` (1 автозаморозка на календарную ISO-неделю при пропуске ровно 1 дня), агрегация активных ошибок, история диалогов, учёт тренажёра глаголов и атомарный JSON-бэкап/восстановление (`sessionLength`, `iosInstallDismissed`, `botNotificationsEnabled` и настройки уведомлений имеют безопасные дефолты);
   - `core/fsrs/` — чистая обёртка над `ts-fsrs` (`previewNextIntervals`, `formatIntervalRu`, `deriveDefaultRating`);
   - `core/analytics/` — детерминированный расчёт `True Retention` (без первичных `New` знакомств), распределения зрелости карточек, прогноза нагрузки на 14 дней (`get_retrievability`), карты слабых мест по `GrammarNode` и тепловой карты активности;
   - `core/writing/` — банк тем (`prompts.ts`), офлайн-анализатор маркеров и генератор промптов (`localAnalyzer.ts`), Zod-схема ответа (`schemas.ts`) и опциональный BYOK-клиент (`llmClient.ts`: OpenAI-compatible и Google Gemini REST API);
   - `core/export/` — экспорт личного словаря (и опционально правил) в `Anki TSV` (заголовки Anki 2.1.54+) и `CSV` для Excel (UTF-8 BOM, RFC 4180);
   - `core/audio/` — `AudioProvider`, `StaticAudioProvider`, `WebSpeechAudioProvider` (iOS Safari фиксы) и `HybridAudioProvider` (`audioService`);
   - `core/feedback/` — `hapticsService` (приоритетная цепочка: `Telegram.WebApp.HapticFeedback` в TMA → `navigator.vibrate` → iOS `<input type="checkbox" switch>` + мягкие Web Audio звуки строго в контексте пользовательского жеста);
   - `core/notifications/` — конфигурация сборки (`pushConfig.ts`), движок эскалации в стиле Duolingo (`escalation.ts`: режимы `gentle` / `duolingo` / `drama`, тихие часы через полночь, подстановка `{streak}` / `{dueCount}` / `{weakTopic}`), клиент двойного контура разрешений и тихой синхронизации (`pushClient.ts`: `getPushCapability`, `enableWebPush`, `syncPushState`, `urlBase64ToUint8Array`) и офлайн-фоллбэк в Календарь (`icsCalendar.ts`);
   - `core/telegram/` — интеграция Telegram Mini App без тяжёлых SDK: детекция по непустому `initData`, инициализация, синхронизация темы/safe-area и системная кнопка «Назад» (`telegramService.ts`), чанкованный бэкап в `Telegram.WebApp.CloudStorage` с лимитом ≤3000 UTF-8 байт на ключ (`cloudBackup.ts`), и тихая синхронизация статуса тренировок/тестовых напоминаний с `tg-bot-worker/` через `VITE_TG_BOT_API_URL` (`botSync.ts`);
   - `core/evaluator/` — нормализация строк (унификация апострофов, безопасный белый список сокращений без апострофа), проверка 5 типов дриллов и диалогов (`checkDialogueGap`), естественный пословный diff (сохраняет совпавшие сокращения вроде `didn't` без раскрытия в `+ did + not`) и неблокирующая орфографическая подсказка `softWarningRu`;
   - `core/pwa/` — чистая детекция подсказки установки PWA для iOS Safari (`iosInstall.ts`) и запрос `navigator.storage.persist()` (`storagePersistence.ts`);
   - `core/session/` — чистый сборщик ежедневной сессии с пресетами `sessionLength` (`quick`/`standard`/`deep`) и финальным мини-диалогом, `buildMistakesSession`, очередь повторов и черновик активной сессии `sessionDraft` (`draft.ts`, TTL 12 часов в `localStorage`);
   - `core/verbs/` — объединение/дедупликация неправильных глаголов из активных паков, фильтрация по паттернам (`AAA`/`ABB`/`ABC`/`IAU`), проверка V2/V3 и контекста.
4. **`src/store/`** координирует UI-состояние, переключение паков, активную сессию (единственная запись FSRS-оценки при переходе «Далее», сохранение/восстановление `sessionDraft`), `streakStatus`, аудио/тактильные/push/Telegram/LLM-настройки, тихую синхронизацию Web Push и Telegram-бота, облако Telegram, письмо и синхронизацию с `core/db/`.

## 4. Приватность API-ключей (BYOK), Web Push, Telegram, аудио, PWA и FSRS
- **API-ключи и `pushClientId` НИКОГДА не попадают в резервную копию (включая `Telegram.WebApp.CloudStorage`):** `core/db/backup.ts` через `isExcludedFromBackupSettingKey` вычищает `llmApiKey` / любые `*apiKey*` и device-local `pushClientId` при экспорте JSON и сохраняет локальные значения устройства при восстановлении бэкапа. Пользовательские настройки расписания (`nagLevel`, `reminderTime`, `quietHoursStart`, `quietHoursEnd`, `botNotificationsEnabled`) сохраняются в бэкапе.
- **Контекст пользовательского жеста (iOS Safari / PWA):** `audioService`, `hapticsService` и `Notification.requestPermission()` (внутри `enableWebPush`) вызываются строго синхронно в обработчике пользовательского клика/тапа, без предварительных `await`.
- **Гибридный `audioService` (`HybridAudioProvider`):** запускает статический MP3 синхронно без `await` до `audio.play()`; при отсутствии ключа в `manifest.json` или ошибке загрузки откатывается на `WebSpeechAudioProvider`. Не включать `audio/**/*.mp3` в `injectManifest.globPatterns`.
- **Кастомный Service Worker (`src/sw.ts`, `registerType: 'prompt'`):** `vite.config.ts` собирает `src/sw.ts` через `strategies: 'injectManifest'` без принудительного `skipWaiting` (обновление только по сообщению `SKIP_WAITING`, баннер в `App.tsx` откладывается во время активной сессии). Воркер кэширует `https://telegram.org/js/telegram-web-app.js` стратегией `NetworkFirst` (`networkTimeoutSeconds: 2`, `foxyeng-tg-sdk-v1`), обрабатывает `push` (иконка и URL относительно `self.registration.scope`, `setAppBadge`), `notificationclick` (фокус открытого окна или `openWindow`) и `pushsubscriptionchange`.
- **Клавиатура без свайпов:** шорткаты (`1`–`4`, `R`, `H`) игнорируются при фокусе в `<input>` / `<textarea>`, `Enter` защищён от `event.repeat`.
- **Единая запись FSRS:** переоценка сложности (`Снова / Трудно / Хорошо / Легко`) в `SessionView` выполняется в памяти и записывается в `reviewLogs` **ровно один раз** при переходе «Далее» (`ratingOverride`).

## 5. Контракты контента и добавление новых паков
- Все 5 типов дриллов описаны через `z.discriminatedUnion('type', [...])`: `contrast_cloze`, `morph_drill`, `tile_builder`, `error_spotting`, `micro_translate`.
- `DialogueSchema` описывает интерактивный мини-диалог (3–6 реплик, `gap` обязан содержать `___` в `textEn`).
- `LexemeSchema` поддерживает поля тренажёра глаголов (`verbPattern`, `ipa`, `acceptedV2`, `acceptedV3`, `collocations`, `contextExamples`).
- Каждый `GrammarNode` обязан содержать `formula`, `markers` и `ruTrap`.
- **Глобальная уникальность ID:** `id` у `grammarNodes`, `lexemes`, `drills` и `dialogues` обязаны быть уникальными между **всеми** паками (при добавлении JSON-пака регистрируй его в `src/content/registry.ts`).
- У вариантов `contrast_cloze` не начинать `explanationRu` с `"Верно!"`.
- **Актуальные 10 паков (A2 → B2):** `core-tenses-a2` (A2), `future-forms-a2-b1` (A2-B1), `irregular-verbs-core` (A2-B1, 80 глаголов), `past-narrative-a2-b1` (A2-B1), `b1-conditionals-passive` (B1), `b1-modals-articles` (B1), `b1-gerund-infinitive-prepositions` (B1), `b1-b2-relative-linking` (B1-B2), `b2-perfect-reported` (B2), `b2-hypotheticals-wishes` (B2).

## 6. Правила тестирования, PWA и Definition of Done
- **Любые изменения в `src/core/**` обязаны быть покрыты юнит-тестами в `tests/` (Vitest).**
- Импорт бэкапа обязан проходить Zod-валидацию **до** очистки таблиц Dexie и поддерживать старые `v1`-бэкапы без `writingEntries` и `botNotificationsEnabled`.
- В `vite.config.ts` сохранять `base: process.env.VITE_BASE_PATH || './'`, `manualChunks` (без предупреждений >500 kB) и `strategies: 'injectManifest'` с `globIgnores: ['audio/**/*.mp3']` + `CacheFirst` (`foxyeng-audio-v1`) + `NetworkFirst` (`foxyeng-tg-sdk-v1`) в `src/sw.ts`.
- Перед завершением любой задачи все проверки обязаны проходить с кодом 0:
  ```bash
  npm run audio:dry-run
  npm run typecheck
  npm test
  VITE_BASE_PATH="/FoxyEng/" npm run build
  (cd push-worker && npm ci && npm run typecheck)
  (cd tg-bot-worker && npm ci && npm run typecheck)
  ```

## 7. Команды
- `npm run dev` — локальный dev-сервер.
- `npm run generate:icons` — генерация PNG-иконок для iOS и PWA.
- `npm run audio:dry-run` — инвентаризация фраз для MP3 без сети.
- `npm run audio:generate` — генерация недостающих MP3 через `edge-tts`.
- `npm run typecheck` — строгая проверка типов TypeScript (приложение + `src/sw.ts`).
- `npm test` — полный прогон Vitest.
- `npm run validate:content` — валидация всех JSON-паков, ссылочной целостности и глобальной уникальности ID.
- `npm run build` — production-сборка со static assets и кастомным Service Worker (`dist/sw.js`).
- `push-worker/`: `npm ci && npm run typecheck` / `npm run deploy` — проверка типов и деплой Push Worker.
- `tg-bot-worker/`: `npm ci && npm run typecheck` / `npm run deploy` — проверка типов и деплой Telegram Bot Worker.
