# Nordshelf

Учебный интернет-магазин: один NestJS-монолит вместо набора микросервисов, витрина на React и админка на Refine. Проект сохраняет все механики прежней микросервисной версии: каталог, поиск, корзину, заказы с резервированием склада, оплату Stripe, уведомления по почте и аналитику.

## Что внутри

- `backend/`: NestJS 11, Prisma 7, Postgres 16. Модули по функциям: авторизация, пользователи и сессии, каталог (категории, атрибуты, товары, склад), поиск, заказы, платежи, уведомления, аналитика. Транзакции через `@nestjs-cls/transactional`, контракт описан в OpenAPI.
- `client/`: витрина на React 19, Vite, TypeScript и MobX. Корзина, оформление заказа, оплата картой через Stripe Elements, история заказов.
- `admin-panel/`: админка на Refine и Ant Design. Каталог, заказы и доставка, отчёты аналитики.
- Поиск работает прямо в Postgres (`pg_trgm`): опечатки, фасеты, подсказки. Отдельных брокера, поискового движка и очередей нет.

## Как работает заказ

1. Заказ создаётся с заголовком `Idempotency-Key`: повторный запрос не создаёт дубль.
2. Товары резервируются под блокировкой строк (`SELECT ... FOR UPDATE`), порядок блокировок фиксирован, поэтому два покупателя одного товара не создают взаимную блокировку.
3. Stripe создаёт `PaymentIntent`, клиент оплачивает его в форме.
4. Webhook `payment_intent.succeeded` подтверждает резерв, заказ становится `confirmed`; письма уходят после коммита транзакции.
5. Неоплаченный заказ закрывается по таймеру, а отмена оплаченного возвращает деньги.

## Запуск

1. Скопируйте `.env.example` в `.env` и `backend/.env.example` в `backend/.env`, задайте пароль и секрет.
2. Поднимите базу и почтовую заглушку: `npm run infra` (Postgres на порту 5543, Mailhog на 8025).
3. Создайте тестовую базу один раз: `docker compose exec postgres createdb -U nordshelf nordshelf_test`.
4. `cd backend && npm install && npx prisma migrate deploy && npm run db:seed`.
5. Установите зависимости в `client/` и `admin-panel/`.
6. `npm run work` (в VS Code Ctrl+Shift+B) поднимает Docker-инфраструктуру, бэкенд (8080), витрину (5173), админку (5174), Prisma Studio, пересылку вебхуков Stripe (`npm run stripe`) и открывает в браузере Swagger и Mailhog.

Сид работает без сети: товары лежат в `backend/prisma/seed-data/products.source.json` (194 товара, `npm run db:seed:fetch` обновляет файл из dummyjson). Он создаёт админа, дерево категорий (7 разделов), шесть атрибутов (бренд, гарантия, доставка, возврат, вес) и историю цен; повторный запуск ничего не дублирует и не затирает правки. `npm run db:seed:demo` добавляет трёх покупателей, 70 заказов за два месяца и поисковые запросы, чтобы отчёты аналитики не были пустыми. `--reset-admin` сбрасывает пароль админа, в production сид не запускается без `--force`.

Админ создаётся сидом из `ADMIN_EMAIL` и `ADMIN_PASSWORD`. Письма подтверждения видны в Mailhog: http://localhost:8025.

## Оплата

Нужны тестовые ключи Stripe: `STRIPE_SECRET_KEY` и `STRIPE_WEBHOOK_SECRET` в `backend/.env`. Без них заказы не создаются (ответ 502).
Вебхук: `POST /api/webhooks/stripe`, локально его можно пересылать через `stripe listen`.

## API и типы

Контракт описан в OpenAPI. Документация в dev-режиме: http://localhost:8080/api/docs. После изменения DTO или контроллеров:

```
cd backend && npm run openapi
cd ../client && npm run api:types
cd ../admin-panel && npm run api:types
```

Типы фронтов (`src/types/api.generated.ts`) генерируются из `backend/openapi.json`, руками их не правят.

## CI

`.github/workflows/ci.yml` на каждый push и pull request гоняет: линтер, `tsc` и тесты бэкенда на настоящем Postgres, проверку, что `openapi.json` и сгенерированные типы фронтов актуальны, линтер и сборку клиента и админки.

## Проверки

- `cd backend && npm test` (нужны Postgres и база `nordshelf_test`).
- `npm run lint` и `npx tsc --noEmit` в `backend/`, `npm run build` и `npm run lint` в `client/` и `admin-panel/`.

План переноса со старых микросервисов: `docs/migration-plan.md`.
