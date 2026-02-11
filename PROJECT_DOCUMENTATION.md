# Flash Deal Cart API — Complete Project Documentation

This document describes the **Flash Deal Cart Reservation & Checkout API** in full: what it is, what it does, how to use it, which technologies it uses and why, and how those technologies work together.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [What This Project Is For](#2-what-this-project-is-for)
3. [Features and Capabilities](#3-features-and-capabilities)
4. [How to Use This Project](#4-how-to-use-this-project)
5. [Technology Stack — What and Why](#5-technology-stack--what-and-why)
6. [How the Technologies Work](#6-how-the-technologies-work)
7. [System Architecture and Data Flow](#7-system-architecture-and-data-flow)
8. [API Reference Summary](#8-api-reference-summary)
9. [Project Structure](#9-project-structure)
10. [Configuration and Environment](#10-configuration-and-environment)
11. [Reliability, Concurrency, and Security](#11-reliability-concurrency-and-security)
12. [Reservation and Expiration Deep Dive](#12-reservation-and-expiration-deep-dive)

---

## 1. Project Overview

**Flash Deal Cart API** is a **backend REST API** built for e-commerce or marketplace scenarios where products have **limited stock** and must be **temporarily reserved** before purchase. Think of flash sales, limited drops, or high-demand items where you cannot sell more than you have.

The API allows clients to:

- **Create products** with an initial stock limit.
- **Reserve** one or more products for a specific user (like “add to cart”) with a **time limit** (e.g. 10 minutes).
- **Checkout** to turn that reservation into a permanent order and reduce stock in the database.
- **Cancel** a reservation so the stock is released for others.
- **Query product status** to see total stock, reserved quantity, and available quantity.

The system is designed so that **stock is never oversold**: concurrent reservations and checkouts are handled with **Redis locks** and **database row locking**, and reserved counts are kept in sync even when reservations expire automatically.

---

## 2. What This Project Is For

- **Use case:** Flash deals, limited-stock sales, or any flow where users “hold” items for a short time before paying.
- **Audience:** Backend for web or mobile apps; also suitable as a reference implementation for reservation/checkout with Redis and PostgreSQL.
- **Goal:** Provide a production-style API that correctly handles concurrency, expiration, and validation, with clear separation between HTTP layer (controllers) and business logic (services).

---

## 3. Features and Capabilities

| Feature                    | Description                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Product management**     | Create products with name, optional SKU, and initial stock.                                                        |
| **Product status**         | Get total stock, reserved stock, and available stock per product.                                                  |
| **Reservation (cart)**     | Reserve multiple products in one request for a user; 10-minute TTL by default.                                     |
| **All-or-nothing reserve** | If any item in a reserve request fails (e.g. insufficient stock), all items reserved in that request are released. |
| **Checkout**               | Convert the user’s reserved cart into an order, reduce DB stock, and clear Redis reservation.                      |
| **Cancel reservation**     | User can release their reservation before it expires; stock is returned to “available”.                            |
| **Automatic expiration**   | Reserved carts expire after the TTL; a background job keeps reserved counts correct.                               |
| **No overselling**         | Per-product Redis lock during reserve; `SELECT ... FOR UPDATE` at checkout.                                        |
| **Rate limiting**          | Reserve and checkout endpoints are rate-limited (e.g. 10 requests per 60 seconds per user/IP).                     |
| **Validation**             | All inputs validated via DTOs and `class-validator`.                                                               |
| **Error handling**         | Global exception filter; consistent JSON (`statusCode`, `message`, `error`).                                       |
| **API docs**               | Swagger UI at `/api` and Postman collection in the repo.                                                           |
| **Health check**           | `/health` reports PostgreSQL and Redis connectivity.                                                               |

---

## 4. How to Use This Project

### Prerequisites

- **Node.js** (v18 or v20 recommended) and **npm**
- **PostgreSQL** (14 or newer)
- **Redis** (6 or newer)

### Quick Start

1. **Clone and install**

   ```bash
   git clone <repository-url>
   cd "Task For Senew Tech"
   npm install
   ```

2. **Start PostgreSQL and Redis** (e.g. with Docker):

   ```bash
   docker run -d --name postgres -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=flash_deal_db -p 5432:5432 postgres:15-alpine
   docker run -d --name redis -p 6379:6379 redis:7-alpine
   ```

3. **Configure environment**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` and set database and Redis connection details (see [Configuration](#10-configuration-and-environment)).

4. **Run the application**
   ```bash
   npm run start:dev
   ```
   The API will be available at `http://localhost:3000`. Swagger UI: **http://localhost:3000/api**.

### Typical Flow

1. **Create a product** — `POST /products` with `{ "name": "Widget", "totalStock": 100 }`.
2. **Check status** — `GET /products/:id/status` to see total, reserved, and available stock.
3. **Reserve** — `POST /reservations` with `{ "userId": "user-123", "items": [{ "productId": "<uuid>", "quantity": 2 }] }`.
4. **Checkout or cancel** — `POST /checkout` with `{ "userId": "user-123" }` to create an order, or `DELETE /reservations` with `{ "userId": "user-123" }` to cancel.

### NPM Scripts

| Script               | Description                              |
| -------------------- | ---------------------------------------- |
| `npm run start:dev`  | Run in watch mode (development).         |
| `npm run build`      | Compile TypeScript to `dist/`.           |
| `npm run start:prod` | Run production build (`node dist/main`). |
| `npm run test`       | Run tests (Jest).                        |

---

## 5. Technology Stack — What and Why

### Overview

| Technology                              | Role in this project              | Why it is used                                                                       |
| --------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------ |
| **Node.js**                             | Runtime                           | Event-driven, fast for I/O-heavy APIs; huge ecosystem.                               |
| **TypeScript**                          | Language                          | Static types reduce bugs and improve refactoring and tooling.                        |
| **NestJS**                              | Application framework             | Structure (modules, controllers, services), DI, validation, and Swagger integration. |
| **PostgreSQL**                          | Primary database                  | ACID, reliable, supports row-level locking for safe checkout.                        |
| **Redis**                               | Reservation store & rate limiting | In-memory speed, TTL for expiration, atomic operations for counts and locks.         |
| **TypeORM**                             | ORM for PostgreSQL                | Entity mapping, transactions, and `SELECT ... FOR UPDATE` support.                   |
| **ioredis**                             | Redis client                      | Robust Node.js Redis client with Promise API.                                        |
| **class-validator / class-transformer** | Validation                        | Declarative validation on DTOs; integrates with NestJS pipes.                        |
| **Swagger (OpenAPI)**                   | API documentation                 | Interactive docs and machine-readable API spec.                                      |

### Why These Choices Are Better for This Project

- **NestJS over plain Express:** Clear separation of controllers (HTTP only) and services (business logic). Built-in dependency injection makes it easy to swap the reservation store (e.g. different Redis key layout) or add tests. Validation and exception filters are applied globally without cluttering controllers.

- **PostgreSQL over MongoDB:** The task requires strong consistency and no overselling. PostgreSQL gives ACID transactions and row-level locks (`SELECT ... FOR UPDATE`), so two checkouts never deduct from the same row concurrently. A document store would require application-level locking or different patterns.

- **Redis for reservations:** Reservations are short-lived and must expire. Redis provides TTL on keys, atomic INCR/DECR, and fast reads/writes. Storing reservations in PostgreSQL would require a cleanup job and more complex logic; Redis is the right tool for “temporary, expiring state.”

- **TypeScript:** The domain has many IDs (product, order, user) and nested objects (reserve items, order items). Types catch mistakes at compile time and make the codebase easier to maintain.

---

## 6. How the Technologies Work

### Node.js and the event loop

The API runs on Node.js. Each request is handled asynchronously: when the controller calls the service, and the service awaits the database or Redis, Node.js can serve other requests. This makes the server efficient under many concurrent connections without spawning a thread per request.

### NestJS: modules, controllers, and services

- **Modules** (e.g. `ProductModule`, `ReservationModule`) group related controllers, services, and providers. They define what is visible to the rest of the app (exports/imports).
- **Controllers** handle HTTP: they parse the request, validate input (via DTOs and the global `ValidationPipe`), call one or more services, and return the response. They do **not** contain business logic.
- **Services** contain all business logic: loading products, checking stock, updating Redis, running DB transactions. They are injected where needed (e.g. controller injects service, service injects repository and reservation store).

This keeps the API layer thin and the domain logic testable and reusable.

### PostgreSQL and TypeORM

- **PostgreSQL** stores products, orders, and order items. TypeORM maps these to entities (e.g. `Product`, `Order`, `OrderItem`).
- **Transactions** are used for checkout: the service starts a transaction, locks product rows with `SELECT ... FOR UPDATE`, decrements `totalStock`, creates the order and order items, then commits. On any failure, the transaction is rolled back.
- **Synchronize** (development only) creates/updates tables from entities. For production, you would use migrations and disable synchronize.

### Redis: reservation store and rate limiting

- **Reservation store:** Redis holds:
  - **User reservation:** Key `flash_deal:reservation:user:{userId}` — hash of `productId → quantity`. TTL is set (e.g. 600 seconds).
  - **Reserved per product:** Key `flash_deal:reserved:product:{productId}` — string value (integer). No TTL; updated when users reserve, checkout, or cancel.
  - **Locks:** Key `flash_deal:reservation:lock:product:{productId}` — used with `SET NX EX` for per-product mutual exclusion during reserve.
- **Rate limiting:** Keys like `flash_deal:ratelimit:reserve:{userId}`. Each request does `INCR`; on first request, `EXPIRE` is set (e.g. 60 seconds). If count exceeds the limit (e.g. 10), the guard returns 429.

### Validation and error handling

- **class-validator** runs on DTOs when the request body is passed to the controller. The global `ValidationPipe` uses `class-transformer` to turn plain objects into class instances, then runs validators. Invalid input results in 400 with a list of errors.
- **AllExceptionsFilter** catches all exceptions. For `HttpException` it uses the exception’s status and message; for unknown errors it returns 500 and logs the error. Responses always have the shape `{ statusCode, message, error }`.

---

## 7. System Architecture and Data Flow

### High-level architecture

```
┌─────────────┐     HTTP      ┌──────────────────────────────────────────────────┐
│   Client    │ ◄──────────► │                  NestJS API                       │
│ (Postman,   │              │  Controllers → Services → Repositories / Redis    │
│  frontend)  │              └──────────────────────────────────────────────────┘
└─────────────┘                                    │           │
                                                   ▼           ▼
                                          ┌──────────────┐  ┌──────────────┐
                                          │  PostgreSQL │  │    Redis      │
                                          │  (products,  │  │ (reservations,│
                                          │   orders)    │  │  rate limits) │
                                          └──────────────┘  └──────────────┘
```

- **Controllers** receive HTTP, validate, and delegate to **services**.
- **Services** use **TypeORM** (repositories) for PostgreSQL and the **reservation store** (Redis) for reservations. Order service also runs **transactions** for checkout.
- **Redis** holds temporary reservation state and rate-limit counters; **PostgreSQL** holds persistent products and orders.

### Data flow: Reserve

1. Client sends `POST /reservations` with `userId` and `items`.
2. Reservation service clears any existing reservation for that user (release previous reserved counts).
3. For each item (in sorted order by productId to avoid deadlock):
   - Acquire Redis lock for that product.
   - Read reserved count from Redis and product from DB; check `reserved + quantity <= totalStock`.
   - If OK, increment `reserved:product:{productId}` and record the item in a “reserved in this request” list.
   - Release lock.
4. If all items succeed, write user reservation hash with TTL.
5. If any item fails, decrement Redis reserved for everything in “reserved in this request” and rethrow (all-or-nothing).

### Data flow: Checkout

1. Client sends `POST /checkout` with `userId`.
2. Order service reads user reservation from Redis. If empty, returns 400 (no active reservation).
3. Start DB transaction; lock involved product rows with `SELECT ... FOR UPDATE` (ordered by product id).
4. Re-check stock (totalStock − reserved) for each product; if any insufficient, rollback and throw 409.
5. Decrement `Product.totalStock`, create `Order` and `OrderItem` rows, commit.
6. After commit: decrement Redis reserved for each product and delete user reservation. If Redis fails, log for reconciliation (DB is already committed).

### Data flow: Expiration

- User reservation keys have TTL; when they expire, Redis deletes them.
- A **scheduled job** (e.g. every 2 minutes) scans all `reservation:user:*` keys, aggregates per-product reserved quantities from the remaining hashes, and sets `reserved:product:{productId}` to that value (or deletes the key if zero). So when a user key disappears, the next run effectively “releases” that user’s reserved count.

---

## 8. API Reference Summary

Base URL: `http://localhost:3000` (or your `PORT`).

| Method | Path                   | Body                                           | Description                                    |
| ------ | ---------------------- | ---------------------------------------------- | ---------------------------------------------- |
| POST   | `/products`            | `{ name, totalStock, sku? }`                   | Create a product.                              |
| GET    | `/products/:id/status` | —                                              | Get totalStock, reservedStock, availableStock. |
| POST   | `/reservations`        | `{ userId, items: [{ productId, quantity }] }` | Reserve items (rate-limited).                  |
| DELETE | `/reservations`        | `{ userId }`                                   | Cancel reservation.                            |
| POST   | `/checkout`            | `{ userId }`                                   | Checkout reserved cart (rate-limited).         |
| GET    | `/health`              | —                                              | Health check (DB + Redis).                     |

- **Product IDs** are UUIDs (from create product response).
- **userId** is an application-defined string (e.g. `"user-123"`).
- **Validation:** All request bodies are validated; invalid input returns 400. Missing product or insufficient stock returns 404 or 409 as appropriate. Rate limit exceeded returns 429.

Full request/response schemas and examples are in **Swagger** at `http://localhost:3000/api` and in the **Postman** collection at `postman/Flash-Deal-Cart-API.postman_collection.json`.

---

## 9. Project Structure

```
src/
├── main.ts                    # Bootstrap: ValidationPipe, exception filter, Swagger, correlation ID
├── app.module.ts              # Root module: config, TypeORM, feature modules
├── config/                    # Env-based config (database, redis, app)
│   ├── app.config.ts
│   ├── database.config.ts
│   └── redis.config.ts
├── common/                    # Shared filters, guards, middleware, decorators
│   ├── constants/error-messages.const.ts
│   ├── decorators/rate-limit-scope.decorator.ts
│   ├── filters/http-exception.filter.ts
│   ├── guards/rate-limit.guard.ts
│   └── middleware/correlation-id.middleware.ts
├── health/                    # Health check controller (DB + Redis)
├── modules/
│   ├── product/               # Create product, product status
│   │   ├── product.controller.ts
│   │   ├── product.service.ts
│   │   ├── entities/product.entity.ts
│   │   └── dto/
│   ├── reservation/           # Reserve, cancel, expiry job, Redis store
│   │   ├── reservation.controller.ts
│   │   ├── reservation.service.ts
│   │   ├── reservation-expiry.service.ts
│   │   ├── reservation-store.module.ts
│   │   ├── providers/redis-reservation.store.ts
│   │   ├── constants/redis-keys.const.ts, redis-tokens.const.ts
│   │   ├── interfaces/reservation-store.interface.ts
│   │   └── dto/
│   └── order/                 # Checkout
│       ├── checkout.controller.ts
│       ├── order.service.ts
│       ├── entities/order.entity.ts, order-item.entity.ts
│       └── dto/
postman/
└── Flash-Deal-Cart-API.postman_collection.json
```

- **Config** is loaded via `@nestjs/config`; database and Redis can use URL or host/port.
- **Reservation store** is abstracted behind `IReservationStore`; the Redis implementation is provided in `reservation-store.module` and injected with a token (so the app does not depend on the concrete Redis client outside that module).

---

## 10. Configuration and Environment

All configuration is driven by environment variables. Copy `.env.example` to `.env` and set values as needed.

| Variable                                                                                | Description                                            | Example                                   |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| `PORT`                                                                                  | HTTP server port                                       | `3000`                                    |
| `NODE_ENV`                                                                              | Environment (development/production)                   | `development`                             |
| `DATABASE_URL`                                                                          | PostgreSQL connection string (optional)                | `postgresql://user:pass@host:5432/dbname` |
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME` | PostgreSQL connection (used if `DATABASE_URL` not set) | —                                         |
| `REDIS_URL`                                                                             | Redis connection string (optional)                     | `redis://localhost:6379`                  |
| `REDIS_HOST`, `REDIS_PORT`                                                              | Redis connection (used if `REDIS_URL` not set)         | `localhost`, `6379`                       |
| `RESERVATION_TTL_SECONDS`                                                               | Reservation TTL in seconds                             | `600` (10 minutes)                        |

- In **development**, TypeORM can use `synchronize: true` so the schema is created/updated from entities. For **production**, disable synchronize and use migrations; never commit `.env` (it is in `.gitignore`).

---

## 11. Reliability, Concurrency, and Security

### No overselling

- **Reserve:** Per-product Redis lock ensures that for each product, only one request at a time can read reserved, check against totalStock, and update Redis. So `reserved` never exceeds what the DB allows.
- **Checkout:** A single transaction with `SELECT ... FOR UPDATE` on the product rows ensures that two checkouts cannot both read the same stock and both succeed. Stock is decremented once per successful checkout.
- **Expiration:** The reconciliation job sets `reserved:product:{id}` from the sum of current user reservations only, so expired keys no longer contribute; no double-decrement.

### Validation and error handling

- Every endpoint that accepts input uses a DTO with `class-validator` decorators. Invalid or unexpected fields result in 400.
- Domain errors map to appropriate status codes: 404 (product not found), 409 (insufficient stock or lock conflict), 400 (no reservation, bad request). The global filter ensures a consistent JSON shape and logs 5xx and correlation IDs where applicable.

### Rate limiting

- Reserve and checkout are protected by a Redis-based rate limit guard (e.g. 10 requests per 60 seconds per identifier). Identifier is `userId` from the body when present, otherwise client IP. Exceeding the limit returns 429.

### Correlation ID

- Middleware attaches a correlation ID to each request so that logs for the same request can be traced across the application.

---

## 12. Reservation and Expiration Deep Dive

### Why reservations and TTL?

In a flash sale, you do not want users to hold items indefinitely. A time limit (e.g. 10 minutes) gives other users a chance to get stock if the first user abandons the cart. Redis TTL automatically removes the key when the time is up, so the system does not need to store or scan expiry timestamps in the database.

### Redis keys used for reservations

- **`flash_deal:reservation:user:{userId}`** — Hash: `productId → quantity`. TTL = e.g. 600 s. Represents “this user has this many of each product reserved.”
- **`flash_deal:reserved:product:{productId}`** — String (integer). Sum of all users’ reservations for that product. Updated on reserve, checkout, and cancel; reconciled by the expiry job.
- **`flash_deal:reservation:lock:product:{productId}`** — Lock key. `SET key 1 NX EX 10` to acquire; `DEL` to release. Prevents two reserve requests from updating the same product’s reserved count at the same time.

### Why a scheduled job instead of keyspace notifications?

Keyspace notifications (e.g. on key expiry) would require subscribing to Redis events and parsing expired keys to decrement reserved. This project uses a **scheduled job** that runs every 2 minutes:

1. Scan all `flash_deal:reservation:user:*` keys.
2. For each key, read the hash and add each product’s quantity into an aggregated map.
3. Set each `flash_deal:reserved:product:{productId}` to the aggregated value (or delete if zero).

When a user key expires and disappears, the next run simply does not include it, so the reserved count drops automatically. This avoids duplicate or missed expiry events and keeps the logic simple.

### All-or-nothing reserve (multi-SKU rollback)

If a client reserves product A and product B in one request, and B fails (e.g. insufficient stock), the service must not leave A reserved without B. So the service tracks “reserved in this request” and, on any failure, decrements Redis reserved for every item in that list before rethrowing. The outcome is either “all items reserved and user reservation written” or “no items reserved and error returned.”

---

This document, together with the **README** (quick start and run instructions) and **Swagger/Postman** (exact request/response formats), gives a complete and detailed picture of the project: what it is, what it’s for, how to use it, which technologies it uses and why, and how they work.
