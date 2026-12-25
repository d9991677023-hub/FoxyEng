# AGENTS.md — Инженерные правила FoxyEng

Этот документ фиксирует архитектурные границы, контракты и критерии качества для разработчиков и ИИ-агентов, работающих с репозиторием **FoxyEng**.

## 1. Назначение и принципы продукта
- **FoxyEng** — offline-first PWA для ежедневного изучения английского с упором на грамматику, контраст времён и активный дрилл (не только карточки слов).
- **100% client-side / offline-first:** никаких обязательных бэкенд-сервисов; вся статика, ленивые чанки контент-паков, PNG/SVG-иконки и JSON кэшируются через Workbox (`vite-plugin-pwa`).
- **Mobile-first (iOS Safari PWA):** управление одной рукой (нижняя навигация, крупные tap targets ≥ 44px), корректные safe-area отступы, светлая и тёмная темы, регулярный экспорт/импорт JSON-бэкапа (защита от очистки IndexedDB в iOS, напоминание раз в 7 дней).

## 2. Технологический стек
- Vite + React 19 + TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`).
- Tailwind CSS v4 (`@tailwindcss/vite`) + `lucide-react`.
- Хранение: `dexie` (IndexedDB). Состояние UI и текущей сессии: `zustand`.
- Интервальные повторения: `ts-fsrs`.
- Валидация контента и бэкапов: `zod`.
- Тесты: `vitest` + `fake-indexeddb`.
- Генерация растровых PNG-иконок: `@resvg/resvg-js` (`scripts/generate-icons.mjs`).

## 3. Архитектурные границы (строгие правила)
1. **`src/features/**` (UI-слой) НЕ импортирует напрямую `dexie` или `ts-fsrs`.**
   - Вся работа с БД, FSRS-планировщиком, проверкой ответов и сборкой сессий идёт исключительно через `src/core/**` и `src/store/useAppStore.ts`.
   - Запрещены прямые обращения к `db` (`FoxyEngDatabase`) из React-компонентов.
2. **`src/content/**` (слой данных и контрактов)** содержит:
   - строгие Zod-схемы (`schemas.ts`);
   - легковесный реестр с ленивыми `import()` (`registry.ts`);
   - асинхронный загрузчик с кэшем и проверкой ссылочной целостности (`loader.ts`);
   - JSON-паки (`packs/*.json`).
   - Контент не зависит от React, Zustand, Dexie или `ts-fsrs`.
3. **`src/core/**` (доменная логика)** не зависит от React-компонентов и UI-стилей:
   - `core/db/` — схема Dexie, CRUD-репозиторий, напоминание о бэкапе и атомарный JSON-бэкап/восстановление;
   - `core/fsrs/` — чистая обёртка над `ts-fsrs`;
   - `core/evaluator/` — нормализация строк, проверка 5 типов упражнений и генерация пословного diff;
   - `core/session/` — чистый сборщик ежедневной сессии и очередь повторов ошибок.
4. **`src/store/`** координирует UI-состояние, переключение паков, активную сессию и синхронизацию с `core/db/`.

## 4. Контракты контента и добавление новых паков
- Все 5 типов упражнений описаны через `z.discriminatedUnion('type', [...])`:
  - `contrast_cloze`
  - `morph_drill`
  - `tile_builder`
  - `error_spotting`
  - `micro_translate`
- Каждый `GrammarNode` обязан содержать `formula`, `markers` и `ruTrap` (типичная ошибка русскоязычных).
- Каждый `grammarNodeId` и `lexemeId` внутри `drills` обязан существовать в соответствующем списке пака.
- **Глобальная уникальность ID:** `id` у `grammarNodes`, `lexemes` и `drills` обязаны быть уникальными между **всеми** паками, чтобы исключить коллизии в Dexie/FSRS.
- При добавлении нового файла `src/content/packs/*.json` обязательно зарегистрируй его в `src/content/registry.ts` через динамический `import()` и прогони `npm run validate:content`.
- **Любое добавление или изменение JSON-паков обязано проходить `npm run validate:content` (и `tests/content.validation.test.ts`).**

## 5. Правила тестирования, PWA и Definition of Done
- **Любые изменения в `src/core/**` обязаны быть покрыты юнит-тестами в `tests/` (Vitest).**
- Импорт бэкапа в `core/db/backup.ts` обязан проходить Zod-валидацию **до** очистки таблиц Dexie.
- При изменении логотипа перегенерируй PNG-иконки командой `npm run generate:icons`; `tests/pwa-assets.test.ts` проверяет сигнатуру PNG и точные размеры.
- Не отключать `strict` и `noUncheckedIndexedAccess` в `tsconfig.json`; не использовать `any` и небезопасные подавления типов без крайней необходимости.
- В `vite.config.ts` сохранять настраиваемый `base: process.env.VITE_BASE_PATH || './'` и `manualChunks` (без предупреждений о чанках >500 kB) для корректного деплоя на GitHub Pages.
- Перед завершением любой задачи все проверки обязаны проходить с кодом 0:
  ```bash
  npm run generate:icons
  npm run typecheck
  npm test
  VITE_BASE_PATH="/FoxyEng/" npm run build
  ```

## 6. Команды
- `npm run dev` — локальный dev-сервер.
- `npm run generate:icons` — генерация PNG-иконок для iOS и PWA из SVG-мастера.
- `npm run typecheck` — строгая проверка типов TypeScript.
- `npm test` — полный прогон Vitest.
- `npm run validate:content` — валидация всех JSON-паков, ссылочной целостности и глобальной уникальности ID.
- `npm run build` — production-сборка со static assets и Service Worker.
