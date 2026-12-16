# WasteWise AI frontend

The React, TypeScript, Vite, and Recharts frontend connects to the FastAPI
backend, including its database-backed account, product, inventory, and
reporting APIs.

## Prerequisites

- Node.js 20 or later and npm.
- The project backend environment and saved ML artifacts for predictions.
- MySQL is not needed for the health and prediction endpoints used here.

## Install dependencies

From the project root:

```powershell
cd frontend
npm.cmd install
```

## Configure the API URL

The default backend URL is `http://127.0.0.1:8000`. To use a different URL,
copy `.env.example` to `.env.local` and set `VITE_API_BASE_URL`, for example:

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Restart Vite after changing environment variables. `VITE_` values are bundled
into browser code; never put passwords, tokens, or database credentials in
them.

## Run the services

Start the backend separately from the project root:

```powershell
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload
```

Then start the frontend in a second terminal:

```powershell
cd frontend
npm.cmd run dev
```

Open `http://127.0.0.1:5173`. Vite is pinned to that address and port so its
origin remains allowed by the backend CORS configuration. If port 5173 is
already in use, reuse the running frontend or stop it before starting another;
Vite will not silently switch to a port the backend does not allow.

## Build and test

Run from `frontend`:

```powershell
npm.cmd run build
npm.cmd test
```

`npm.cmd run build` runs the TypeScript project build and Vite production
build. `npm.cmd test` runs the frontend API and component tests.

## API and interpretation notes

The frontend calls:

- `GET /health`
- `GET /api/v1/health/models`
- `POST /api/v1/predictions/demand`
- `POST /api/v1/predictions/expiry-risk`
- `GET`, `POST /api/v1/products`
- `GET`, `PATCH`, `DELETE /api/v1/products/{product_id}`
- `GET`, `POST /api/v1/inventory/batches`
- `GET`, `PATCH /api/v1/inventory/batches/{batch_id}`
- `GET /api/v1/inventory/transactions`
- `POST /api/v1/inventory/postings`
- `POST /api/v1/auth/login`
- `GET /api/v1/auth/session`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/email-verification/complete`
- `POST /api/v1/auth/email-verification/request`
- `POST /api/v1/auth/password-reset/request`
- `POST /api/v1/auth/password-reset/complete`
- `POST /api/v1/auth/username-recovery/request`
- `GET /api/v1/auth/account`
- `POST /api/v1/auth/account/email-verification`

Products and inventory lists use backend pagination (`limit`/`offset`) and
show loading, empty, retry, and API error states. Receipt submissions create
new batches through the stock-posting endpoint. Sale, adjustment, and
confirmed-waste submissions require a product and batch, display the
server-returned balance, and use idempotency keys for safe retries. The legacy
transaction endpoint remains ledger-only. Direct batch creation remains
available to legacy API clients but should not be used for routine receipts.
No sample products, batches, or transactions are automatically inserted.
The legacy transaction list combines stock-posted and ledger-only rows without
a per-row posting marker, so it must not be used alone to reconstruct balances.

These frontend tests mock API responses. They verify UI behavior, not live
MySQL CRUD or row-locking compatibility. Live MySQL integration remains
unverified until tested against a dedicated test database. Auth recovery and
profile routes require authentication migration 002 followed by migration
003 on an existing MySQL schema. Email delivery requires SMTP configured in
the backend environment; do not put SMTP secrets in frontend environment
variables.

The demand model currently supports product IDs 1001–1010. Its selector is
based on the saved model artifact; the backend remains authoritative. Supply
real history with at least 28 consecutive daily observations. No example
observations or predictions are preloaded.

Expiry-risk predictions estimate the dataset's supplied simulated
`expiry_risk_label`. They have not been independently validated against
real-world expiry outcomes and must not be treated as verified spoilage risk.

## Troubleshooting

- **Connection refused or API unavailable:** start the backend, confirm
  `http://127.0.0.1:8000/health` responds, and check `VITE_API_BASE_URL`.
- **CORS error:** open the frontend at one of the two default Vite origins
  listed above. If using another origin, it must be explicitly allowed by the
  backend CORS configuration.
- **Model artifact unavailable:** check the backend model-status endpoint and
  confirm the existing saved artifacts are present. The frontend does not
  train or download models.
- **HTTP 422:** check the returned validation message, including the demand
  history row format, supported product ID, and required expiry-risk fields.
