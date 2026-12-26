# SECURITY.md - Требования кибербезопасности (OWASP Top 10 & API Security Top 10)

> Основано на стандартах OWASP Top 10 (2025), OWASP API Security Top 10 и практиках из `secure-coding-rules`, `apisec-skills` и `cursor-security-rules`. Обязательно к исполнению, так как приложение размещается в публичном доступе для студентов.

---

## 1. Защита облачного Sync ID (OWASP API1: BOLA / Anti-Enumeration)

Проблема 4-символьного ID (`TO-2TES`): ~1 млн комбинаций перебирается простым скриптом за пару минут.

### Требования:
1. **Криптостойкий формат новых ID:**
   - 8 случайных символов в 2 группах: `TO-XXXX-XXXX` (алфавит из 32 непутающихся символов `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` → $32^8 \approx 1.09 \times 10^{12}$ комбинаций, 40 бит энтропии).
   - Генерация **строго через `crypto.getRandomValues()`** (CSPRNG) - использование `Math.random()` категорически запрещено.
   - **Обратная совместимость:** сервер принимает на чтение/обновление как новые `TO-XXXX-XXXX`, так и старые 4-символьные ID (`TO-XXXX`), чтобы существующие коды пользователей не сломались, но все *новые* коды генерируются только 8-символьными.
2. **Хеширование ключей на сервере (`api/sync.ts`):**
   - Входящий `id` нормализуется (`trim().toUpperCase()`), валидируется регулярным выражением, после чего вычисляется **SHA-256** (с использованием встроенного Web Crypto `crypto.subtle.digest` или `node:crypto`):
     `hash = sha256((process.env.SYNC_PEPPER ?? '') + ':' + normalizedId)`.
   - Ключ в Upstash Redis: `sync:v2:<hash>` (с fallback-чтением старого ключа для обратной совместимости при первом запросе и миграцией на хешированный ключ).
   - Открытые Sync ID **никогда не логируются** на сервере.

---

## 2. Rate Limiting и защита от злоупотреблений (OWASP API4)

Без лимитов злоумышленник или баг на клиенте за 10 минут исчерпает бесплатную квоту Upstash Redis.

### Требования к `api/sync.ts`:
- Определять IP клиента из `x-forwarded-for` (первый IP в списке) или `x-real-ip` (с хешированием IP перед сохранением в Redis, чтобы не хранить персональные IP в открытом виде).
- Реализовать скользящий/минутный лимит в Upstash Redis (`INCR` + `EXPIRE 60` через pipeline):
  - **Чтение/обновление (`GET` / `POST`):** максимум **30 запросов в минуту** с одного IP.
  - **Создание нового ID (`action: 'create'`):** максимум **5 созданий в минуту** с одного IP.
- При превышении возвращать HTTP **`429 Too Many Requests`** с заголовком `Retry-After: 60` и понятным сообщением JSON `{ error: 'Слишком много запросов. Повторите через минуту.' }`.

---

## 3. Строгая валидация входных данных и защита от перезаписи (OWASP API3 / API8)

1. **Методы и заголовки:**
   - Разрешены только `GET` и `POST` (и `OPTIONS` для preflight). На остальные - `405 Method Not Allowed`.
   - Для `POST` проверять `Content-Type: application/json` и жёсткий лимит размера тела **≤ 16 384 байт (16 КБ)**; при превышении - `413 Payload Too Large`.
   - Запрещать кросс-доменные мутации: проверять заголовок `Origin` (если он присутствует, разрешать только совпадение с `Host` / `VERCEL_URL` / `localhost` в dev-режиме; никакого `Access-Control-Allow-Origin: *`!).
2. **Allowlist-валидация JSON-схемы (никакого доверия клиенту):**
   - Запрещать любые ключи, связанные с Prototype Pollution: `__proto__`, `constructor`, `prototype` (рекурсивная проверка + создание объектов через `Object.create(null)` или строгий allowlist копируемых ключей).
   - Проверять строго:
     - `schemaVersion === 2`
     - `rev`: целое неотрицательное число (`0 <= rev <= 1_000_000`)
     - `disciplines`: не более 30 ключей, каждый `disciplineId` матчит `/^[a-z0-9-]{2,40}$/`
     - `questionStatuses`: не более 300 записей на дисциплину; ключи `/^q\d{1,3}$/`, значения строго из множества `'none' | 'learning' | 'mastered'`
     - `masteredFlashcardIds`: массив строк (не более 200 элементов), каждая строка матчит `/^[a-zA-Z0-9_-]{1,40}$/`
   - На сервере сохранять **только провалидированный пересобранный объект** (отбрасывая любые лишние поля от клиента).
3. **Оптимистичная блокировка по ревизии (`rev`):**
   - При `POST /api/sync` сервер сравнивает присланный `baseRev` с текущим `stored.rev` в Redis:
     - Если `stored.rev > baseRev` - возвращать `409 Conflict` с актуальным серверным объектом `{ conflict: true, data: stored }`, чтобы старое устройство не затёрло свежий прогресс с другого устройства. Клиент аккуратно уведомляет пользователя или мержит данные.
     - Если ок - инкрементирует `rev = stored.rev + 1`, проставляет серверный `updatedAt = Date.now()` и сохраняет с TTL `15552000` (180 дней).
4. **Sanitized Errors и запрет кэширования:**
   - Все ответы `/api/sync` обязаны содержать `Cache-Control: no-store, no-cache, must-revalidate` и `Pragma: no-cache`.
   - **Никогда** не возвращать клиенту `err.message`, `err.stack`, URL Redis, имена переменных окружения или внутренние детали.

---

## 4. Безопасные HTTP-заголовки в `vercel.json`

В `vercel.json` настроить `headers` для `/(.*)` и безопасные `rewrites`:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "vite",
  "installCommand": "npm install",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "Content-Security-Policy",
          "value": "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://challenges.cloudflare.com https://fonts.googleapis.com https://fonts.gstatic.com; frame-src https://challenges.cloudflare.com; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests"
        },
        {
          "key": "Strict-Transport-Security",
          "value": "max-age=63072000; includeSubDomains; preload"
        },
        {
          "key": "X-Content-Type-Options",
          "value": "nosniff"
        },
        {
          "key": "X-Frame-Options",
          "value": "DENY"
        },
        {
          "key": "Referrer-Policy",
          "value": "no-referrer"
        },
        {
          "key": "Permissions-Policy",
          "value": "camera=(self), microphone=(), geolocation=(), payment=(), usb=()"
        }
      ]
    },
    {
      "source": "/sw.js",
      "headers": [
        { "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" }
      ]
    }
  ],
  "rewrites": [
    {
      "source": "/((?!api/|assets/|sw\\.js|manifest\\.webmanifest|icon\\.svg|pwa-|apple-touch-icon).*)",
      "destination": "/index.html"
    }
  ]
}
```

---

## 5. Чистый фронтенд и чистый DevTools в продакшене

1. **Никаких Source Maps и отладочных логов:**
   - В `vite.config.ts`: `build.sourcemap = false`.
   - Удалять все вызовы `console.log`, `console.debug`, `console.info`, `debugger` в production-сборке (через настройки минификатора Vite 8 / Oxc / esbuild).
2. **Защита от XSS:**
   - Категорически запрещены `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, динамическая вставка скриптов (за исключением ленивой загрузки официального скрипта `https://challenges.cloudflare.com/turnstile/v0/api.js` по явному действию пользователя в модальном окне создания ID). Весь контент из JSON и поисковая подсветка рендерятся исключительно безопасными React-элементами.
3. **Защита секретов и чистота `localStorage`:**
   - Никакие серверные токены (`UPSTASH_REDIS_REST_TOKEN`, `SYNC_PEPPER`, `TURNSTILE_SECRET_KEY`) не должны иметь префикс `VITE_` и не должны попадать в клиентский бандл.
   - Не хранить в `localStorage` ничего лишнего - только минимальный JSON прогресса, флаг согласия, `syncId`, настройки чтения (`fontSize`), историю поиска и недавние материалы.
   - После обработки `?sync=...` или `?code=...` из URL **мгновенно очищать строку запроса** через `window.history.replaceState`, чтобы Sync ID не оставался в истории браузера, вкладках и случайных скриншотах.

---

## 6. Антиспам-каптча, Proof-of-Work и защита от флуда ID (`action: 'create'`)

При создании нового облачного ID (и только при создании - обычные сохранения и вход по существующему ID остаются мгновенными) применяются оба слоя защиты:

1. **Слой A: Cloudflare Turnstile (`theme: 'dark'`)**
   - Если задан `VITE_TURNSTILE_SITE_KEY`, на клиенте лениво подгружается `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` и отправляется `turnstileToken` в `POST /api/sync`.
   - Если задан `TURNSTILE_SECRET_KEY`, сервер обязательно проверяет токен через `https://challenges.cloudflare.com/turnstile/v0/siteverify` (при неудаче - `403 Forbidden`).
2. **Слой B: Серверный Challenge-Response Proof-of-Work (SHA-256) + Honeypot**
   - `GET /api/sync?challenge=1` (rate-limit: 15/мин на IP) выдаёт подписанный HMAC-SHA256 вызов `{ nonce, difficulty: 16, exp, sig }`.
   - Клиент решает задачу в `src/utils/pow.ts` через `crypto.subtle.digest('SHA-256', ...)` асинхронно с уступкой главному потоку каждые 500 итераций.
   - При `action: 'create'` сервер проверяет honeypot, подпись `sig`, срок `exp`, одноразовость `nonce` (`SET pow:used:<nonce> 1 NX EX 180`) и количество ведущих нулевых бит SHA-256.
3. **Жёсткие лимиты создания ID в Redis (OWASP API4):**
   - Не более **3 новых ID за 10 минут** и **10 новых ID в сутки** с одного хешированного IP (`rl:create10m:<ipHash>`, `rl:create24h:<ipHash>`).
   - Глобальный предохранитель: не более **300 новых ID в час** на весь сервис (`rl:global:create1h`).
4. **Запрет утечки метаданных:**
   - В ответах `/api/sync` и UI не раскрываются внутренние ключи Redis, IP, стектрейсы и технические номера ревизий `rev`.
