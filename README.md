# Flash Deal Cart Reservation & Checkout API

A NestJS API for flash-deal cart reservation and checkout. Users reserve limited-stock products with a 10-minute Redis TTL; checkout finalizes the order and reduces permanent stock in PostgreSQL. No overselling is guaranteed via atomic reservation and DB row locking.

---

## 1. How to Start the Project

### Prerequisites

- **Node.js** (v18 or v20 recommended) and **npm**
- **PostgreSQL** (14+)
- **Redis** (6+)

### Running PostgreSQL and Redis

- **Option A — Docker**

  ```bash
  docker run -d --name postgres -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=flash_deal_db -p 5432:5432 postgres:15-alpine
  docker run -d --name redis -p 6379:6379 redis:7-alpine
  ```

- **Option B — Local install**  
  Install PostgreSQL and Redis for your OS, start the services, and ensure they listen on the ports used in `.env` (defaults: PostgreSQL `5432`, Redis `6379`).

### Setup and run

1. **Clone the repository**

   ```bash
   git clone <repo-url>
   cd "Task For Senew Tech"
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Configure environment**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` and set your database and Redis connection details. At minimum:
   - Database: `DATABASE_URL` (or `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME`)
   - Redis: `REDIS_URL` (or `REDIS_HOST`, `REDIS_PORT`)
   - `RESERVATION_TTL_SECONDS=600` (10 minutes; optional, this is the default)

4. **Start the application**

   ```bash
   npm run start:dev
   ```

   The API runs at `http://localhost:3000` (or the port set by `PORT`). Swagger docs: **http://localhost:3000/api**.

5. **Migrations**  
   This project uses TypeORM `synchronize: true` in development, so the schema is created/updated automatically. For production, disable `synchronize` and use migrations.

### Useful commands

| Command              | Description          |
| -------------------- | -------------------- |
| `npm run start:dev`  | Run in watch mode    |
| `npm run build`      | Build for production |
| `npm run start:prod` | Run production build |
| `npm run test`       | Run tests            |

---

## 2. Tech Stack Choices

| Technology     | Role              | Why                                                                                             |
| -------------- | ----------------- | ----------------------------------------------------------------------------------------------- |
| **Node.js**    | Runtime           | Fast, widely used, good ecosystem for APIs.                                                     |
| **TypeScript** | Language          | Type safety and better maintainability.                                                         |
| **NestJS**     | Framework         | Clear layers (controllers, services, modules), built-in validation and dependency injection.    |
| **PostgreSQL** | Persistent store  | ACID, row-level locking (`SELECT ... FOR UPDATE`) for checkout to prevent overselling.          |
| **Redis**      | Reservation store | Fast, TTL for automatic expiry, atomic operations (INCR, Lua/lock) for safe reservation counts. |

Permanent data (products, orders, order items) lives in PostgreSQL; temporary reservations (who reserved how many of which product) live in Redis with a 10-minute TTL.

---

## 3. How Reservation Lock Logic Works

### Step-by-step

1. **Reserve (add to cart)**
   - Client sends `POST /reservations` with `userId` and `items: [{ productId, quantity }, ...]`.
   - For each product, the service uses a **per-product Redis lock** so only one request at a time updates that product’s reserved count.
   - It checks: `reserved + quantity <= totalStock` (total stock from DB, reserved from Redis).
   - It then increments Redis `reserved:product:{productId}` and stores the user’s reservation in `reservation:user:{userId}` with a **TTL** (e.g. 10 minutes).
   - If any item fails (not found or insufficient stock), **all items reserved in that request are released** (all-or-nothing).

2. **Checkout**
   - Client sends `POST /checkout` with `userId`.
   - Service runs a **single DB transaction**:
     - Reads the user’s reservation from Redis.
     - For each product, `SELECT ... FOR UPDATE` to lock the row, then decrement `totalStock` and create `Order` + `OrderItem` rows.
   - After a successful commit, the user’s reservation is **cleared from Redis**.
   - If anything fails (e.g. stock changed), the transaction is rolled back and Redis is left as-is for the user to retry or cancel.

3. **Cancel reservation**
   - Client sends `DELETE /reservations` with `userId`.
   - Service removes the user’s reservation from Redis and **decrements** `reserved:product:{productId}` for each product they had reserved.

4. **Expiration**
   - Reservation keys in Redis have a **TTL** (e.g. 10 minutes). When they expire, the keys disappear.
   - A **scheduled job** (see below) periodically recomputes `reserved` per product from the remaining user reservation keys, so reserved counts stay correct without double-decrement.

### Concurrency

- **Reserve:** Per-product Redis lock ensures that for a given product, only one request at a time updates reserved count and user reservation, so we never exceed `totalStock`.
- **Checkout:** A single transaction with `SELECT ... FOR UPDATE` on products ensures two checkouts never deduct from stale stock.
- **Rate limiting:** Reserve and checkout endpoints are rate-limited (e.g. 10 requests per 60 seconds per user/IP) to reduce abuse.

---

## 4. How Expiration Works

Reservation keys in Redis are set with a **TTL** (e.g. **10 minutes**, configurable via `RESERVATION_TTL_SECONDS`). When the TTL expires, Redis automatically deletes the key.

This project does **not** use Redis keyspace notifications. Instead, a **scheduled job** runs inside the app (e.g. every 2 minutes):

- It scans all `reservation:user:*` keys still present in Redis.
- It aggregates, per product, how many units are reserved by those users.
- It then sets each `reserved:product:{productId}` key to that aggregated value (or deletes it if zero).

So when a user’s key expires and disappears, the next run of the job will no longer count that user’s reservation, and `reserved` for the product is effectively decremented. This avoids double-decrement and keeps reserved counts in sync with actual reservation keys.

---

## 5. API Documentation (Swagger & Postman)

### Swagger (OpenAPI)

With the app running, open:

- **Swagger UI:** [http://localhost:3000/api](http://localhost:3000/api)
- **OpenAPI JSON:** [http://localhost:3000/api-json](http://localhost:3000/api-json) (for import into Postman or other tools)

Documented endpoints:

| Method | Path                   | Description                              |
| ------ | ---------------------- | ---------------------------------------- |
| POST   | `/products`            | Create a product (name, totalStock)      |
| GET    | `/products/:id/status` | Get total stock, reserved, and available |
| POST   | `/reservations`        | Reserve items to cart (userId, items)    |
| DELETE | `/reservations`        | Cancel reservation (userId)              |
| POST   | `/checkout`            | Checkout reserved cart (userId)          |
| GET    | `/health`              | Health check (PostgreSQL + Redis)        |

### Postman collection

A Postman collection with sample requests for every endpoint is in the repo:

- **Path:** `postman/Flash-Deal-Cart-API.postman_collection.json`

Import this file into Postman. Set the collection variable `baseUrl` to `http://localhost:3000` (or your server URL). You can also import the OpenAPI spec from `/api-json` into Postman to generate a collection.

---

## Repo and env

- **.gitignore:** Excludes `node_modules/`, `.env`, `dist/`, IDE files, logs.
- **.env.example:** Lists all supported environment variables with dummy values and short comments. Copy to `.env` and fill in real values.
