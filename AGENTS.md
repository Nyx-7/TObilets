# AGENTS.md - Карта проекта Studium для ИИ-агентов

Компактная точка входа по архитектуре. Сначала смотри правила экономии контекста и таблицу `Задача -> Файлы`, не сканируй репозиторий целиком.

## Правила экономии контекста (ОБЯЗАТЕЛЬНО)

- **НЕ читай целиком** `src/data/disciplines/**/*.json` (> 1.7 МБ) и `bun.lock` (~50 КБ), если задача явно не касается редактирования учебного контента. Структуру JSON смотри в `src/types/exam.ts`, через максимум 25 строк или короткий `node -e`.
- **Работай точечно:** выбери 2-5 целевых файлов по таблице ниже. В крупных файлах (`src/components/QuestionsView.tsx`, `src/components/TopicsView.tsx`, `src/App.tsx`, `src/hooks/useExamProgress.ts`, `src/components/SyncModal.tsx`) сначала ищи строки через `grep` и читай только нужный диапазон.
- **Не перечитывай** `DESIGN.md`, `SECURITY.md`, `SPACE_REALISTIC_3D.md` и `DISCIPLINE_GENERATOR_RULES.md`, если задача их напрямую не затрагивает.

## Куда смотреть под конкретную задачу

| Задача | Файлы |
| --- | --- |
| Роутинг, история Back, смена экранов | `src/App.tsx`, `src/utils/router.ts`, `src/utils/scrollMemory.ts`, `src/hooks/useModalHistoryBack.ts` |
| Навигация, нижний морфинг-док и шапка | `src/components/Header.tsx`, `src/components/Navigation.tsx`, `src/components/DisciplinesMenu.tsx` |
| Главная и Библиотека (папки, дерево, закрепление) | `src/components/HomeView.tsx`, `src/components/DisciplinesView.tsx`, `src/components/LibraryFolderIcon.tsx`, `src/components/Footer.tsx`, `src/hooks/usePinnedDisciplines.ts`, `src/utils/pinnedDisciplines.ts`, `src/utils/libraryTree.ts`, `src/data/library.json` |
| Теория (Темы/Лекции/Практикум, разделы, аккордеон) | `src/components/TopicsView.tsx`, `src/components/ContentRenderer.tsx`, `src/utils/listMarkers.ts` |
| Формулы KaTeX и схемы/изображения (lightbox) | `src/components/MathFormula.tsx`, `src/utils/katexLoader.ts`, `src/utils/mathParser.ts`, `src/utils/mathFormulaHelper.ts`, `src/components/ImageLightbox.tsx` |
| Билеты, доп. вопросы, карточки, аудиоплеер | `src/components/QuestionsView.tsx`, `src/components/TicketAudioBar.tsx`, `src/hooks/useTicketAudioPlayer.ts`, `src/hooks/useStudyAudioPlayer.ts`, `src/utils/audioTextPrep.ts`, `src/components/FlashcardsTrainer.tsx`, `src/components/RandomQuizModal.tsx`, `scripts/generate-audio.py`, `.github/workflows/generate-audio.yml` |
| Глобальный поиск (`Ctrl+K`) | `src/utils/search.ts`, `src/components/SearchOverlay.tsx` |
| Свайпы и жесты | `src/hooks/useSwipeSheet.ts`, `src/hooks/useInteractiveSwipeBack.ts` |
| Прогресс, облачная синхронизация, QR, антиспам | `src/hooks/useExamProgress.ts`, `src/components/SyncModal.tsx`, `src/components/QrScannerView.tsx`, `src/utils/progressCodec.ts`, `src/utils/pow.ts`, `api/sync.ts` |
| Космический фон, светлая тема и зима | `src/components/SpaceBackground.tsx`, `src/components/SeasonalOverlay.tsx`, `src/config/season.ts`, `src/hooks/useTheme.ts`, `src/hooks/useSeasonalMode.ts`, `src/styles/lightTheme.css`, `src/index.css` |
| PWA, установка, офлайн и автоподхват дисциплин | `vite.config.ts`, `public/sw.js`, `src/hooks/usePwaInstall.ts`, `src/components/InstallPwaButton.tsx`, `src/utils/swUpdater.ts`, `src/data/disciplines/index.ts`, `src/data/library.json`, `src/data/disciplines/mdk-01-01/`, `src/data/disciplines/mdk-06-01/` |
| Приветствие, о платформе, настройки | `src/components/WelcomeModal.tsx`, `src/components/AboutModal.tsx`, `src/components/SettingsPopover.tsx` |
| Локальный конструктор `/studio` (только dev) | `vite/studioPlugin.ts`, `src/studio/StudioApp.tsx`, `src/studio/AudioGenModal.tsx`, `src/studio/LibraryTreePanel.tsx`, `src/studio/contentHealth.ts`, `src/studio/ContentHealthModal.tsx`, `src/studio/StudioSelect.tsx`, `src/studio/StudioQuickJump.tsx`, `src/studio/StudioTourModal.tsx`, `src/studio/studioApi.ts`, `src/studio/contentImporter.ts`, `src/studio/mathTree.ts`, `src/studio/VisualFormulaModal.tsx` |

## Ключевые инварианты (не нарушать)

- Тёмный монохром по умолчанию (`#040406`, `#09090B`, `#FAFAFA`, `#A1A1AA`) и опциональная светлая тема «Светлый космос» (`src/styles/lightTheme.css`, авто-определение по теме устройства `'system' | 'dark' | 'light'` через `src/hooks/useTheme.ts`, синхронный CSP-безопасный init в `src/main.tsx` без inline `<script>` в `index.html`); зимний режим управляется в `src/config/season.ts` (`mode: 'auto' | 'on' | 'off'`). В UI и документации использовать только обычный дефис `-` (без U+2014 и U+2013).
- Сохранять требования `SECURITY.md` и заголовки `vercel.json` (CSP, `camera=(self)` для QR, PoW + Turnstile на `action: 'create'`).
- Локальный `/studio` и `/__studio_api/*` строго изолированы через `virtual:studio-app` (`export default null` в production), `import.meta.env.DEV` и Vite `apply: 'serve'` (0 байт в `dist/`). Маршруты Библиотеки: `/library`, `/library/f/<folderId>` (алиас `/disciplines`).
- Основной JS-чанк должен быть `< 500 kB` (дисциплины через `virtual:discipline-data/*` и одиночные `.json` - 1 ленивый чанк на дисциплину, `katex`, `qrcode` и `jsqr` строго lazy-loaded; `/images/` и `/audio/` не попадают в SW `PRECACHE_URLS`, аудио использует Range-безопасный `AUDIO_CACHE_NAME`).
- Использовать `min-h-dvh` (не `min-h-screen`), `history.scrollRestoration = 'manual'`, не вешать `scroll-behavior: smooth` на `html`.
- После любых правок кода запускать: `npx tsc --noEmit`, `npx tsc -p api/tsconfig.json --noEmit`, `npm run build` и unit-тесты (`npx tsx --test src/utils/*.test.ts src/studio/*.test.ts src/config/*.test.ts src/hooks/*.test.ts`).
- **Актуальность:** при добавлении, переименовании или удалении файлов/фич обновляй 1-2 строки в `AGENTS.md` и `README.md`.
