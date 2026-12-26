# Studium

Офлайн-платформа для учёбы и подготовки к экзаменам с конспектами, билетами, карточками и кросс-девайс синхронизацией прогресса в тёмном монохромном оформлении.

## Ключевые возможности

- **Библиотека с деревом папок и drop-in дисциплинами:** автоматический подхват как папок `src/data/disciplines/<id>/` (через `virtual:discipline-data/<id>` в 1 ленивый чанк на дисциплину), так и одиночных файлов `*.json`; произвольная вложенность папок в `src/data/library.json`, режимы «Папки» (проводник) и «Дерево» (`/library`, `/library/f/<id>`, алиас `/disciplines`), плюс закрепление (`usePinnedDisciplines`).
- **Теория:** режимы `Темы`, `Лекции`, `Практикум` (единый раздел с аккордеонами «Практические работы» и «Лабораторные работы»), необязательные верхнеуровневые разделы `sections`/`section` для крупных дисциплин (автоматически скрываются при <= 1 разделе), свёрнутые по умолчанию категории, фильтры, содержание и обратные ссылки на билеты.
- **Формулы и схемы:** ленивый KaTeX (отдельный чанк, полная офлайн-работа, `trust: false`) для блочных формул и встроенного `$...$`, схемы из `/images/` с тёмной адаптацией чертежей и полноэкранным просмотрщиком `ImageLightbox` (pinch-to-zoom, двойной тап, свайп вниз).
- **Билеты, самопроверка и ИИ-озвучка:** 3-статусный прогресс (`Не учил` / `Повторить` / `Знаю`), подвкладки `Доп. вопросы` (с шпаргалкой) и `Карточки` (`FlashcardsTrainer`), случайный билет (`RandomQuizModal`), универсальный аудиоплеер для билетов ОП.9, тем и лекций МДК 06.01 (`TicketAudioBar`, `useTicketAudioPlayer`, `useStudyAudioPlayer`) с защитой от случайного запуска, 4 режимами, караоке-подсветкой слов, таймером сна, Media Session API, офлайн-загрузкой и запасным системным голосом до генерации `.mp3`.
- **Глобальный поиск (`Ctrl+K` / `Cmd+K`):** работает и на русской раскладке, ищет по темам, терминам и номерам билетов с учётом `ё/е`.
- **Облачная синхронизация и офлайн-перенос:** синхронизация v2 по Sync ID через `/api/sync`, QR-код и встроенный сканер камеры, компактный офлайн-кодек прогресса.
- **Мобильная навигация и жесты:** морфинг нижнего дока (2 / 3 / 4 кнопки), интерактивный свайп назад с восстановлением точного скролла списка, шторки drag-to-dismiss, учёт Android Predictive Back (`hasUAVisualTransition`).
- **Атмосфера, темы и PWA:** 3D-космос с Млечным Путём в тёмной теме и дневной «Светлый космос» с живыми созвездиями в светлой (`useTheme` с режимами `Авто` / `Тёмная` / `Светлая`, `src/styles/lightTheme.css`), отключаемая анимация фона, автоматический зимний режим с гирляндой по периметру и кристаллическими снежинками (`src/config/season.ts`, `mode: 'auto' | 'on' | 'off'`), установка PWA с SVG-инструкцией, полноценный офлайн-режим и уведомления об обновлениях.

## Технологический стек

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend / API:** Vercel Serverless Functions (`api/sync.ts`)
- **Хранилище и защита:** Upstash Redis, Cloudflare Turnstile, клиентский PoW

## Структура проекта

```text
.
├── api/
│   ├── sync.ts                  # Serverless API облачной синхронизации v2 (Redis, PoW, Turnstile)
│   └── tsconfig.json            # TypeScript-конфигурация для API
├── public/
│   ├── images/                  # Учебные схемы и изображения (ленивый Cache-First кэш SW)
│   ├── sw.js                    # Service Worker (офлайн-кэш, кэш /images/ и авто-обновления)
│   ├── manifest.webmanifest     # Манифест PWA
│   ├── icon.svg                 # Векторная иконка приложения
│   └── pwa-*.png                # Иконки PWA и apple-touch-icon.png
├── src/
│   ├── App.tsx                  # Роутер, переходы экранов, загрузка дисциплин и модалки
│   ├── main.tsx                 # Точка входа React
│   ├── index.css                # Tailwind v4, тема, аккордеон, морфинг дока, скроллбары
│   ├── styles/lightTheme.css    # Калиброванный слой светлой темы («Светлый небесный атлас»)
│   ├── config/
│   │   ├── brand.ts             # Название и константы бренда
│   │   └── season.ts            # Конфиг зимнего/новогоднего режима (mode: 'auto' | 'on' | 'off')
│   ├── types/exam.ts            # Типы дисциплин, тем, билетов, блоков и синхронизации
│   ├── data/
│   │   ├── flashcards.ts        # Карточки для повторения
│   │   ├── library.json         # Иерархия папок Библиотеки (произвольная вложенность)
│   │   └── disciplines/
│   │       ├── index.ts         # Реестр дисциплин поверх virtual:disciplines-manifest
│   │       ├── mdk-01-01/       # Модульная база МДК 01.01 (meta, themes, lectures, practicum, cheatsheets, tickets)
│   │       ├── mdk-06-01/       # Модульная база МДК 06.01 (17 тем, 14 лекций, 18 карточек)
│   │       └── op-09-ohrana-truda.json # База ОП.9 Охрана труда (одиночный JSON)
│   ├── hooks/
│   │   ├── useExamProgress.ts       # Прогресс, автосохранение и облачная синхронизация
│   │   ├── useInteractiveSwipeBack.ts # Интерактивный свайп назад на мобильных
│   │   ├── useModalHistoryBack.ts   # Закрытие модалок через History API Back
│   │   ├── usePinnedDisciplines.ts  # Закрепление дисциплин в localStorage с синхронизацией вкладок
│   │   ├── usePwaInstall.ts         # Установка PWA и определение iOS/mobile
│   │   ├── useSeasonalMode.ts       # Управление зимним режимом (localStorage + синхронизация вкладок)
│   │   ├── useSwipeSheet.ts         # Drag-to-dismiss для мобильных шторок
│   │   ├── useTheme.ts              # Переключение тёмной и светлой тем (localStorage + CSP-безопасный init)
│   │   ├── useStudyAudioPlayer.ts   # Обёртка аудиоплеера для тем и лекций (TopicsView)
│   │   └── useTicketAudioPlayer.ts  # Аудиоплеер билетов, Range-офлайн, Media Session API и speech fallback
│   ├── utils/
│   │   ├── audioTextPrep.ts     # Токенизация слов, таймкоды караоке и логика режимов плейлиста
│   │   ├── examHelpers.ts       # Фильтры, разделы (extractTopicSections), группировка, оглавление
│   │   ├── libraryTree.ts       # Чистые утилиты дерева папок Библиотеки (без циклов)
│   │   ├── pinnedDisciplines.ts # Валидация, переключение и сортировка закреплённых дисциплин
│   │   ├── pow.ts               # Клиентский Proof-of-Work для создания Sync ID
│   │   ├── progressCodec.ts     # Компактное кодирование/декодирование прогресса
│   │   ├── recentHistory.ts     # История недавних материалов и поисков
│   │   ├── router.ts            # Парсинг и построение URL-маршрутов
│   │   ├── scrollMemory.ts      # Модульный кэш скролла списков по дисциплинам
│   │   ├── search.ts            # Мульти-дисциплинарный поиск и подсветка совпадений
│   │   ├── swUpdater.ts         # Проверка новых билдов и обновление SW
│   │   ├── mathParser.ts        # Безопасный парсер встроенного LaTeX ($...$)
│   │   ├── mathFormulaHelper.ts # Нормализация LaTeX и транслитерация ID
│   │   ├── listMarkers.ts       # Маркеры и нумерация списков в стиле Word
│   │   ├── katexLoader.ts       # Ленивая загрузка KaTeX и его CSS/шрифтов
│   │   └── *.test.ts            # Unit-тесты (node:test через tsx)
│   └── components/
│       ├── Header.tsx, Navigation.tsx, Footer.tsx, DisciplinesMenu.tsx
│       ├── HomeView.tsx, DisciplinesView.tsx, LibraryFolderIcon.tsx
│       ├── TopicsView.tsx, QuestionsView.tsx, ContentRenderer.tsx
│       ├── MathFormula.tsx, ImageLightbox.tsx
│       ├── FlashcardsTrainer.tsx, RandomQuizModal.tsx
│       ├── SearchOverlay.tsx, SyncModal.tsx, QrScannerView.tsx
│       ├── WelcomeModal.tsx, AboutModal.tsx, SettingsPopover.tsx
│       ├── InstallPwaButton.tsx, UpdateToast.tsx, OfflineIndicator.tsx
│       ├── SpaceBackground.tsx, SeasonalOverlay.tsx, BrandLogo.tsx, AnimatedIcons.tsx
│       └── BackToTop.tsx, FontSizeControl.tsx, StatusToggle.tsx
├── AGENTS.md                    # Компактная карта проекта и правила для ИИ-агентов
├── .aiignore                    # Исключения тяжёлых файлов из ИИ-индексации
├── vite.config.ts               # Vite + плагин манифеста дисциплин + precache в sw.js
└── vercel.json                  # Заголовки безопасности и SPA-роутинг
```

## Архитектура в 5 пунктах

1. **Автоподхват дисциплин:** Vite-плагин `studium-disciplines-manifest` в `vite.config.ts` сканирует как папки `src/data/disciplines/<id>/` (виртуальный модуль `virtual:discipline-data/<id>` -> ровно 1 ленивый чанк на дисциплину), так и одиночные `*.json`, формируя `virtual:disciplines-manifest`.
2. **Маршрутизация и скролл:** клиентский History API роутер (`/`, `/library`, `/library/f/:folderId`, алиас `/disciplines`, `/d/:id/topics/:itemId?`, `/d/:id/tickets/:itemId?`), `history.scrollRestoration = 'manual'`, модульная память скролла `src/utils/scrollMemory.ts` и закрытие модалок через `useModalHistoryBack.ts`.
3. **Локальное хранение и синхронизация v2:** прогресс сохраняется на устройстве автоматически; при подключённом Sync ID объединяется с облаком через `api/sync.ts` (проверка схемы, rate-limit, PoW + Turnstile при создании ключа).
4. **Офлайн PWA:** `public/sw.js` кэширует статику и ленивые чанки дисциплин на основе precache-манифеста, автоматически подставляемого при сборке в `vite.config.ts`, а `src/utils/swUpdater.ts` безопасно обновляет версию.
5. **Связанная документация:** `AGENTS.md`, `DESIGN.md`, `SECURITY.md`, `SPACE_REALISTIC_3D.md`, `DISCIPLINE_GENERATOR_RULES.md`.

## Локальный запуск, сборка и тесты

```bash
npm install
npm run dev
```

Проверки перед коммитом или деплоем:

```bash
npm run lint                                 # tsc --noEmit
npx tsc -p api/tsconfig.json --noEmit        # проверка API
npm run build                                # сборка production-бандла в dist/
node --check dist/sw.js                      # синтаксис собранного Service Worker
npx tsx --test src/utils/*.test.ts src/studio/*.test.ts src/config/*.test.ts src/hooks/*.test.ts  # unit-тесты
```

Локальный предпросмотр собранного приложения:

```bash
npm run preview
# или на порту 3000:
npm run start
```

## Локальный конструктор `/studio` (только dev)

В режиме разработки (`npm run dev`) доступен визуальный редактор материалов `http://localhost:3000/studio` (также тихая ссылка в настройках):

- **Изоляция production:** маршрут подключён через виртуальный модуль `virtual:studio-app` (в production-сборке возвращает `export default null`) и `import.meta.env.DEV`, а dev-API плагин `vite/studioPlugin.ts` (`/__studio_api/*`) работает только с `apply: 'serve'`. В production-сборку `dist/` попадает 0 байт кода конструктора и API.
- **Подключение телефона по QR/Wi-Fi:** на localhost Студия открывается напрямую; для телефона в той же сети dev-сервер выбирает физический адаптер `Ethernet`/`Wi-Fi` (с переключателем интерфейсов в модалке, виртуальные адаптеры уходят в конец) и генерирует одноразовый 32-байтный токен в памяти, обмениваемый на `HttpOnly; SameSite=Strict` cookie (`timingSafeEqual` + CSRF-заголовок `X-Studio-Request: 1`).
- **Контент, дерево Библиотеки и бэкапы:** менеджер дерева папок (`LibraryTreePanel.tsx`, drag-and-drop, выбор иконки и порядка), проверка качества материалов (`contentHealth.ts` / `ContentHealthModal.tsx`), дублирование тем в 1 клик, генератор бесплатной озвучки (`AudioGenModal.tsx` поверх `scripts/generate-audio.py` через `execFile` без shell), блочный редактор с перетаскиванием блоков, визуальный конструктор формул (в т.ч. встроенных `$...$`), нумерация списков в стиле Word, изменение размера и обтекание картинок (drag-resize 30-100%, `left/center/right`, `float`), быстрый импорт из Markdown/JSON, сохранение без full-reload (`studium:content-updated`), Undo/Redo, черновики в `localStorage`, автобэкапы в `.studio-backups/` (40 снимков) и мягкий архив `_archive/`.
- **Безопасная синхронизация с GitHub:** если есть `.git`, Студия проверяет обновления через `git fetch`, подтягивает их через `git pull --rebase --autostash` (с автоматическим `git rebase --abort` при конфликте) и коммитит только `src/data/disciplines`, `src/data/library.json`, `public/images` и `public/audio` без `--force`.

## Гибридная ИИ-озвучка (Gemini TTS -> `edge-tts`)

- Локальный запуск на ПК (по умолчанию `--engine hybrid`: Gemini при наличии `GEMINI_API_KEY` + `ffmpeg`, иначе автоматический бесплатный откат на `edge-tts`):
  ```bash
  pip install edge-tts
  npm run audio:mdk06
  npm run audio:op09
  ```
- Скрипт `scripts/generate-audio.py` поддерживает папки (`themes/*.json`, `lectures/*.json`, `tickets.json`) и одиночные `.json`, нормализует формулы и электротехнические сокращения, сжимает Gemini WAV в MP3 64 kbps mono 24 kHz, пишет пословные `.timings.json` и отмечает `engine` (`gemini` / `edge-tts`) и `textHash` в `public/audio/<disciplineId>/manifest.json`.
- Запуск с телефона без ПК: ручной workflow `.github/workflows/generate-audio.yml` (`workflow_dispatch`, поля `discipline`, `kind`, `engine`, `only`) ставит `ffmpeg` и `edge-tts`, передаёт `GEMINI_API_KEY` из Secrets и коммитит только изменения внутри `public/audio/`.
- В `public/sw.js` аудиофайлы никогда не попадают в стартовый `PRECACHE_URLS` и кэшируются лениво в `AUDIO_CACHE_NAME` с поддержкой `206 Partial Content` для Range-запросов.

## Переменные окружения

Без переменных окружения приложение полностью работает локально и офлайн. Переменные нужны только для облачной синхронизации (`/api/sync`):

| Переменная | Назначение | Обязательность |
| --- | --- | --- |
| `UPSTASH_REDIS_REST_URL` | URL базы Upstash Redis (или `KV_REST_API_URL`) | Для облачной синхронизации |
| `UPSTASH_REDIS_REST_TOKEN` | Токен доступа Upstash Redis (или `KV_REST_API_TOKEN`) | Для облачной синхронизации |
| `SYNC_PEPPER` | Серверная соль для SHA-256 хеширования Sync ID | Рекомендуется в production |
| `TURNSTILE_SECRET_KEY` | Секретный ключ Cloudflare Turnstile (антиспам на `create`) | Опционально |

## Добавление новой дисциплины (без правки кода)

1. Подготовь JSON-файл дисциплины по спецификации в `DISCIPLINE_GENERATOR_RULES.md` (схема типов - в `src/types/exam.ts`).
2. Положи файл в `src/data/disciplines/<slug>.json`.
3. Пересобери проект (`npm run build`) - Vite автоматически добавит дисциплину в каталог, поиск, навигацию, роутинг и офлайн-кэш.
