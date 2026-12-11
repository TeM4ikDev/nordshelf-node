# AGENTS.md

Rules for every agent working in this repo.

## Overview

Nordshelf is a web shop: one NestJS backend (monolith), a React storefront and a Refine admin panel.

- `backend/`: NestJS 11, Prisma 7, PostgreSQL. Serves the API under `/api` and, in production, the built `client/dist` and `admin-panel/dist` (`/admin-panel`).
- `client/`: storefront, React 19 + Vite + TypeScript + MobX + Tailwind.
- `admin-panel/`: admin UI, Refine + Ant Design.
- `docker-compose.yml`: Postgres and Mailhog for development; the `prod` profile also builds the backend image.

The mechanics come from the former PHP/Go microservices: JWT sessions, catalog with stock reservations, orders with Stripe payments and refunds, delivery stages, search with facets and typo tolerance, notifications and analytics reports. They now run in one process and one database; there are no queues, outbox or event copies.

## No comments

Write no comments in code, in any language. Only tool directives stay (`eslint-disable`, `/// <reference>`, shebang).

## Backend layout

The backend follows the standard NestJS layout: one feature module per folder at `src/`, wired in `app.module.ts`.

```
src/
  app.module.ts, app.setup.ts, main.ts
  config/        typed AppConfig and the env schema that is validated at boot (config/env.validation.ts)
  common/        constants, decorators, guards, filters, interceptors, middleware, pipes, interfaces, events, dto, utils
  prisma/        PrismaService and the transaction type
  auth/ users/ sessions/ stores/ attributes/ categories/ products/ stock/
  payments/ orders/ search/ notifications/ analytics/ mail/ health/
```

Inside a feature module: `<name>.module.ts`, `<name>.controller.ts`, `<name>.service.ts`, `dto/` (request and response DTOs), `entities/` (types and shapes), `exceptions/`, and small helpers next to what uses them. A larger module groups a sub-feature in its own folder next to the module file (`orders/checkout`, `orders/delivery`, `orders/payments`, `products/images`, `products/prices`). Validation patterns and limits shared by several DTOs live in `common/constants/validation.ts`, shared request helpers in `common/utils`, shared DTOs (pagination) in `common/dto`. A DTO never imports a service; types a DTO needs live in `entities/`. A module exports only its public services. Other modules import the module and inject its services; they never reach into another module's files by path except for its DTOs, entities and exceptions.

## Backend rules

- Controllers are thin: validated DTO in, one service call, response DTO out. Services hold the logic and use `PrismaService` queries through the injected transaction proxy (`@InjectTransaction() private readonly db: Tx`). There is no separate repository layer.
- Every method that returns a promise is `async` (enforced by `@typescript-eslint/promise-function-async`).
- Transactions use `@nestjs-cls/transactional`: put `@Transactional()` on the service method that must be atomic; nested calls join it. A notification is written (`NotificationsService.enqueue`) inside the transaction that causes it, so it commits or rolls back with the change; the caller sends it after the commit with `dispatch`, and `NotificationsTasks` sends any that a crash left pending. Modules talk through exported services; where two modules would depend on each other, one publishes a domain event with `EventEmitter2` (see `category.deleting`).
- Anything that changes stock or order status runs in a transaction and locks the rows first (`SELECT ... FOR UPDATE`): the order, then stock rows sorted by product id.
- Errors are the built-in Nest exceptions or small subclasses named `*Exception` (`NotFoundException`, `ConflictException`, `UnprocessableEntityException`, ...). `HttpExceptionFilter` shapes every error as `{"error": "..."}`, validation errors also carry `{"errors": {"field": ["..."]}}`, and 5xx responses are generic.
- Input is validated with `class-validator` DTOs through the global `ValidationPipe`.
- A single resource is returned as the object itself, a non-paginated list as a bare array, a paginated list as `{ "data": [...], "total": n }`. Never wrap one resource in `{ "data": ... }`.
- The API contract is OpenAPI. Every DTO property carries `@ApiProperty` and every controller method a typed `@ApiOkResponse` or `@ApiCreatedResponse`. After changing a DTO or a controller run `npm run openapi` in `backend/`, then `npm run api:types` in `client/` and `admin-panel/`. The frontends take their types from `src/types/api.generated.ts` (never edit it by hand).
- Security: `helmet` is on, CORS is closed unless `CORS_ORIGINS` is set, uploads are checked by file signature, a reused rotated refresh token ends the whole session, and orders and search are rate limited.
- Reporting (`analytics`) and search run raw SQL over the shared tables on purpose; every other module reaches another module's data only through that module's service.
- Money is an integer in minor units (`priceMinor`, `totalMinor`). No floats.
- Dependencies come through the constructor. The Stripe gateway is chosen by a module factory (`payments.module.ts`).
- Every environment variable is declared in `config/env.validation.ts`; a missing or malformed one stops the boot with a list of the problems. Add new variables there and to `.env.example`.
- Secrets come from env and a missing required one fails at boot. Only `.env.example` files go into git.
- Never log or return password hashes, tokens or the Stripe client secret of someone else's order.
- Strict TypeScript, no `any`, no `@ts-ignore`. Names, messages and exceptions are in English.

## Frontend rules

- Strict TypeScript with no `any`. API types live in `src/types`.
- Components render. Requests and side effects live in services, hooks or stores.
- Errors are read one way: `error` for the message, `errors` for field errors.
- Everything in `VITE_*` is public.

## Commands

Run from the repo root unless stated otherwise.

```bash
docker compose up -d postgres mailhog
cd backend && npx prisma migrate deploy
cd backend && npm run db:seed
npm run work

cd backend && npm test
cd backend && npm run lint
cd backend && npx tsc --noEmit
cd client && npm run build && npm run lint
cd admin-panel && npm run build && npm run lint
```

Backend tests are e2e tests over the real application and a real Postgres database named `<DATABASE_NAME>_test`
(created once with `createdb`); `test/global-setup.ts` applies the migrations to it. Payments and mail are replaced by
fakes. Add a test for every change to money, stock or order status.
