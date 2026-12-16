# WasteWise AI

## Project components

- `frontend/`: React 18 + TypeScript + Vite operations dashboard for products, inventory batches, sales history, discount scenarios, calendar entries, and sell prices.
- `backend/`: FastAPI API with SQLAlchemy connection pooling and the PyMySQL driver.
- `database/schema.sql`: repeat-safe MySQL table definitions for the checked-in datasets.
- `ml/`: model artifacts, training code, and raw inventory, calendar, discount, product, and price CSVs.
- `scripts/import_dataset.py`: streaming, batched import of the actual CSV files.

The dashboard reads its figures and tables from the FastAPI endpoints. It
reports database connection failures in the UI rather than filling the
dashboard with sample figures. The API provides read-only database health,
summary, product, batch, inventory-history, calendar, sell-price, and
discount-scenario endpoints. All six imported datasets can be browsed in the
dashboard. Tables are paginated in groups of 100, searchable within the current
page, and exportable as CSV.

## Configure MySQL (Windows PowerShell)

The MySQL service name observed for this installation is `MySQL80`; check it
before starting it:

```powershell
Get-Service -Name MySQL80
Start-Service -Name MySQL80 # only if it is stopped
Test-NetConnection localhost -Port 3306
```

Create a local backend environment file and enter the MySQL password only in
your editor. Never commit or share it:

```powershell
Copy-Item backend\.env.example backend\.env
notepad backend\.env
```

Set `MYSQL_PASSWORD` to the password for `MYSQL_USER`. Defaults target
`localhost:3306` and the proposed `wastewise_ai` database. A local development
root account is shown as the example user; for regular use, create a dedicated
MySQL account with access only to `wastewise_ai` and set `MYSQL_USER` and
`MYSQL_PASSWORD` to that account. The importer requires permission to create
the database and tables.

An “Access denied” response cannot be fixed by changing the host or inventing a
password. Verify the password, MySQL account's allowed host, and authentication
plugin in MySQL Workbench. If the root password is unknown, use MySQL
Installer's server reconfiguration flow or the official MySQL Windows
root-password reset procedure; do not disable authentication.

## Install, initialize, and import

Run commands from the repository directory:

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements.txt
python scripts\import_dataset.py --init-only
python scripts\import_dataset.py
python -m unittest discover -s backend\tests -v
```

The importer reads the existing files under `ml\data\raw`, including the large
`sell_prices.csv`, in batches of 1,000. It does not generate data, alter the
source files, or delete database records. Use `--dataset products` to import a
single table, `--batch-size 5000` to adjust batch size, or `--init-only` to
create the schema without importing. Reruns preserve rows with existing
primary keys and report them as ignored. Check the printed counts before
relying on imported data.

## Run the API and frontend

Run the API from the repository directory in one PowerShell terminal:

```powershell
backend\.venv\Scripts\Activate.ps1
uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

Run the frontend from the repository directory in a second terminal:

```powershell
Set-Location frontend
npm ci
npm run build
npm run dev -- --host 127.0.0.1
```

Verify `http://127.0.0.1:8000/api/v1/health`, `http://127.0.0.1:8000/api/v1/summary`,
`http://127.0.0.1:8000/docs`, and `http://127.0.0.1:5173`. The API returns
HTTP 503 with a configuration hint when MySQL is unavailable; it does not
silently report a successful connection.