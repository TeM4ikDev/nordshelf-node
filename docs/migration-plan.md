# План: Nordshelf как монолит на NestJS

Цель: перенести магазин Nordshelf (сейчас 7 сервисов на PHP и Go) в один NestJS-бэкенд на основе этого шаблона. Все пользовательские механики сохраняются, межсервисных очередей нет. Фронт (`client/`, `admin-panel/`) переносится из старого проекта и подстраивается под новые пути API.

## Решения

- Вход: email и пароль (как в Nordshelf). Telegram `initData` из шаблона вырезается.
- Поиск: Postgres (`pg_trgm`, `tsvector`), без OpenSearch.
- Ассистент и эмбеддинги не переносятся: ни `assistant`, ни pgvector, ни DeepSeek. Страница и кнопка ассистента убираются из клиента.
- Аналитика: SQL-агрегаты в Postgres, без ClickHouse.
- Фронт: `client/` и `admin-panel/` копируются из Nordshelf поверх шаблона, правятся только пути API и вход.
- Код бэкенда пишет Claude, владелец проверяет по этапам.

## Принципы

- Один бэкенд, одна база Postgres, Redis, MinIO. Без RabbitMQ, outbox, relay и копий данных.
- То, что раньше было событием между сервисами, теперь вызов сервиса внутри одной транзакции Prisma.
- Слои: controller → service → repository. Контроллеры тонкие, в сервисах логика, Prisma только в репозиториях.
- Ошибки: доменные исключения, один фильтр, формат `{ "error": "...", "errors": { "поле": ["..."] } }`.
- Строгий TypeScript, без `any`, без комментариев в коде.
- Деньги только целыми минорными единицами (`priceMinor`), не `number` с дробью.
- Каждый шаг заканчивается рабочим состоянием: сборка, линт и тесты зелёные.

## Вырезать из шаблона

Модули `bots`, `telegram`, `telegram-account`, `relayer`, `gifts`, `broadcast`, TON-часть `payment`, вход через Telegram `initData`, пакеты `@ton/*`, `telegraf`, `nestjs-telegraf`, `telegram`, `qrcode-terminal`, `scripts/tunnel.ps1`. Оставить: `auth` (переделать), `users`, `admin`, `health`, `rate-limit`, `database`, `cron`, `decorators`, `utils`.

## Модули

| Модуль | Что делает | Что переносится |
|---|---|---|
| `auth` | регистрация, вход, JWT access/refresh, сессии, logout, чёрный список, подтверждение почты | auth-service |
| `users` | профиль, роли USER / ADMIN / ANALYST, email менять нельзя | auth-service |
| `stores` | магазины и их статусы | catalog-service |
| `catalog` | категории (дерево), атрибуты, товары, картинки, кэш, история цен | catalog-service |
| `stock` | остатки, резервы со сроком, списание, возврат на склад | catalog-service |
| `orders` | создание с `Idempotency-Key`, статусы по разрешённым переходам, история, стадии доставки | order-service |
| `payments` | Stripe: PaymentIntent, вебхук, возвраты, сверка платежей | order-service |
| `search` | публичный поиск, фасеты, допуск опечаток | search-service |
| `notifications` | письма и их история | notification-service |
| `analytics` | отчёты по пользователям, заказам, поиску, товарам | analytics-service |

## Этапы

1. **Каркас.** Вырезать лишнее из шаблона, добавить `class-transformer`, `ioredis`, общий фильтр ошибок, `ValidationPipe`, правила слоёв (eslint boundaries), `AGENTS.md` для Node. Postgres + Redis + MinIO в compose.
2. **auth и users.** Регистрация, вход, refresh, logout, роли, профиль, письмо подтверждения. Клиент и админка входят новым способом.
3. **catalog.** Магазины, категории, атрибуты, товары, картинки в MinIO, кэш в Redis, история цен. Сид 1164 демо-товаров. Админка каталога работает.
4. **stock и orders.** Резервы с блокировкой строки (`SELECT ... FOR UPDATE` через `$queryRaw` в транзакции), создание заказа, переходы статусов, история, стадии доставки, отмена. Тесты на гонку: два заказа на последнюю единицу.
5. **payments.** Stripe (тестовый режим), вебхук с проверкой подписи, возвраты, фоновая сверка и снятие просроченных заказов через `@nestjs/schedule`.
6. **search.** Поиск, фасеты с подсчётом без собственного фильтра, опечатки в названии.
7. **notifications.** Письма (Mailhog), история, повтор неудачных отправок.
8. **analytics.** Отчёты в SQL.
9. **Финал.** Тесты по всем деньгам и остаткам, README, compose для prod, проверка с нуля.

## Риски

- Поиск и аналитика на Postgres на больших данных будут медленнее, чем OpenSearch и ClickHouse. На 1164 товарах это не заметно.
- Гонки больше не решаются событиями. Резерв и заказ нужно делать в одной транзакции с блокировкой, иначе возможна двойная продажа.
- Stripe-вебхук приходит в любой момент: он обязан быть идемпотентным, а заказ нужно блокировать на время обработки.

## Статус

Сделано: каркас, auth и users, catalog (одна витрина), stock и orders, payments (Stripe), search на Postgres, notifications, analytics на SQL, перенос клиента и админки, сид (194 демо-товара из dummyjson), Dockerfile и compose.
Не переносилось: ассистент, ClickHouse, OpenSearch, RabbitMQ, outbox, MinIO (картинки лежат на диске в `backend/uploads`).
Дальше: OpenAPI и типы для фронтов, безопасность (helmet, CORS, подпись файлов, reuse refresh), единственный магазин без `storeId`, поиск в SQL, уведомления внутри транзакции, схема env, health с базой, CI.
