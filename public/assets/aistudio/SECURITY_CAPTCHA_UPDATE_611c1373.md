# SECURITY_CAPTCHA_UPDATE.md - Антиспам-каптча, защита от флуда ID и разрешения для QR-сканера

> Дополнение к `SECURITY.md` для защиты публичного проекта `Studium` от массового создания фейковых пользователей/ID и спама в Upstash Redis.

---

## 1. Двухуровневая защита создания новых ID (`action: 'create'`)

Чтобы никто не смог скриптом создать тысячи фейковых облачных ID и сжечь квоту Redis, при создании нового ID (и только при создании - чтобы не раздражать реальных студентов при обычной работе!) применяются оба слоя защиты:

### Слой A: Cloudflare Turnstile (основная каптча, 100% бесплатна)
- **На клиенте (`SyncModal.tsx`):**
  - Если задана переменная `import.meta.env.VITE_TURNSTILE_SITE_KEY`, при нажатии «Создать облачный ID» (или внутри блока создания ID) динамически загружается скрипт `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` (строго лениво, только при открытии создания ID, не замедляя загрузку сайта!) и рендерится виджет с параметрами `{ theme: 'dark', size: 'flexible', language: 'ru' }`.
  - Полученный одноразовый `turnstileToken` отправляется в теле `POST /api/sync` при `action: 'create'`.
- **На сервере (`api/sync.ts`):**
  - Если в переменных окружения Vercel задан `TURNSTILE_SECRET_KEY`:
    - Обязательно проверять `turnstileToken` запросом `POST https://challenges.cloudflare.com/turnstile/v0/siteverify` с `secret`, `response` и `remoteip`.
    - Если токен отсутствует или `data.success !== true` -> возвращать `403 Forbidden` с `{ error: 'Подтвердите, что вы не робот, и попробуйте снова.' }`.

### Слой B: Встроенный серверный Challenge-Response Proof-of-Work + Honeypot (работает сразу, даже без Turnstile!)
Чтобы защита работала с первой секунды после деплоя (даже пока пользователь не добавил ключи Turnstile):
1. **Эндпоинт получения задачи:** `GET /api/sync?challenge=1` (rate-limited: до 15/мин на IP):
   - Генерирует одноразовый `nonce` (16 случайных байт hex) + `difficulty` (например, `16` ведущих нулевых бит SHA-256 - решается браузером на телефоне/ПК за ~100-350 мс, но делает массовый спам тысяч запросов накладным).
   - Подписывает `{ nonce, difficulty, exp }` через HMAC-SHA256 с серверным секретом (`SYNC_PEPPER` или деривацией из `UPSTASH_REDIS_REST_TOKEN`), чтобы не хранить лишние ключи в Redis до решения, или сохраняет одноразовый маркер `pow:used:<nonce>` в Redis при погашении (TTL 180 сек) для защиты от replay-атак.
2. **Решение на клиенте (`src/utils/pow.ts`):**
   - Использует нативный `crypto.subtle.digest('SHA-256', ...)` в асинхронном цикле с уступкой главному потоку каждые 500 итераций (не фризит UI!).
   - Отправляет `{ action: 'create', id, data, pow: { nonce, exp, difficulty, sig, counter }, turnstileToken }` на `POST /api/sync`.
3. **Проверка на сервере (`api/sync.ts`) при `action: 'create'`:**
   - Проверяет подпись `sig`, срок `exp`, одноразовость `nonce` (через `SET pow:used:<nonce> 1 NX EX 180` - повторное использование того же решения отклоняется с `403`!).
   - Проверяет, что `SHA-256(nonce + ':' + counter)` действительно имеет `>= difficulty` ведущих нулевых бит.
   - Проверяет скрытое honeypot-поле (если заполнено -> `400`).
4. **Жёсткие лимиты в Redis на создание ID (OWASP API4):**
   - Не более **3 новых ID за 10 минут** и **10 новых ID в сутки** с одного хешированного IP (отдельные счётчики `rl:create10m:<ipHash>` и `rl:create24h:<ipHash>`).
   - Глобальный предохранитель (circuit breaker): не более **300 новых ID в час** на весь сервис (`rl:global:create1h`) - гарантированно защищает бесплатную квоту Upstash даже при распределённой DDoS-атаке с разных IP!

---

## 2. Обновление заголовков безопасности в `vercel.json`

Чтобы на телефоне работал встроенный **QR-сканер с камеры**, а в окне создания ID работала **Cloudflare Turnstile**, необходимо точно обновить два заголовка в `vercel.json` (не ослабляя остальную защиту!):

1. **`Permissions-Policy`:**
   - Заменить `camera=()` на **`camera=(self)`** (камера разрешена только самому сайту `Studium` и только после явного системного запроса браузера по нажатию кнопки «Отсканировать QR-код»).
   - Остальные запреты сохранить: `camera=(self), microphone=(), geolocation=(), payment=(), usb=()`.
2. **`Content-Security-Policy`:**
   - Добавить `https://challenges.cloudflare.com` только в нужные директивы (`script-src`, `frame-src`, `connect-src`):
   ```
   default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests
   ```
3. **Запрет утечки метаданных:**
   - Серверные ответы `/api/sync` никогда не возвращают клиенту внутренние поля Redis, IP или стектрейсы.
   - В UI никогда не отображать внутренние номера ревизий `rev` и технические коды ошибок.
