# Memento Analytics

Memento serves the `/analytics` page on React, TypeScript, Vite, and Recharts. FastAPI reads PostgreSQL via SQLAlchemy. Alembic manages the schema, and the Python CLI imports POS records and reconciles them. The sidebar shows the reference navigation and account. Analytics is the interactive route.

The [SmartBooth app](smartbooth/README.md) uses this analytics engine and dashboard for completed POS sessions. To run it from the repository root in VS Code, choose **Tasks: Run Task → Run SmartBooth with Analytics**.

## Start locally

From the `MementoAnalytics` folder, run these commands with Docker Compose.

```sh
if [ ! -f .env ]; then
  (umask 077; sed '/^MEMENTO_REVIEW_TOKEN=/d' .env.example > .env
   printf 'MEMENTO_REVIEW_TOKEN=%s\n' "$(openssl rand -hex 24)" >> .env)
fi

docker compose up --build -d --wait
docker compose exec api python -m memento.cli import /samples/demo-pos.json
```

Open [http://127.0.0.1:5177/analytics](http://127.0.0.1:5177/analytics). Compose runs migrations during API startup. The demo ends on November 22, 2026 and the dashboard defaults to the latest seven recorded days. Change the dates, booth, or event using the date-range control. The PostgreSQL volume persists across Compose restarts. To stop the services, run `docker compose stop`.

The review dialog accepts the value of `MEMENTO_REVIEW_TOKEN` in your local `.env`. Set `MEMENTO_REVIEWER` to the name attributed to that token and rerun `docker compose up -d api` after changing either setting. Keep the token private. An empty token disables writes. The default ports, users, and database password in `.env.example` are for local development. Use a separate database and configuration for live POS records, and set `MEMENTO_SOURCE=live` when using that database.

## Import, reconcile, and test

```sh
# Replay to verify that the same external versions are recognized.
docker compose exec api python -m memento.cli import /samples/demo-pos.json

# Optional extra statement credits, scoped to one account closing period.
docker compose exec api python -m memento.cli import-statement \
  /samples/statement.csv --period maya-2026-11-22

# Recompute and score an inclusive range of Manila reporting dates.
docker compose exec api python -m memento.cli reconcile --from 2026-10-30 --to 2026-11-22

# The API tests use the seeded local database. Tests of writes roll back.
docker compose exec api pytest -q
docker compose exec web npm test
docker compose exec web npm run build
curl --fail --silent http://127.0.0.1:5177/api/health
(cd frontend && node scripts/verify-browser.mjs)
```

The browser check uses locally installed Chrome or Chromium. Set `CHROME_BINARY` if it is installed at a custom path. It checks the 1282 × 832 Figma geometry, the 390 × 844 mobile layout, asset loading, live data, filters, and the keyboard dialog. It prints the screenshot directory.

Outside Compose, use Python 3.11+, Node 22.12+, and the database in Compose. Run `docker compose up -d --wait db`, then install backend dependencies in a virtual environment with `python3 -m venv .venv` and `.venv/bin/pip install -r requirements-test.txt` from `backend/`. Export any custom database and review settings from `.env` before running the processes. The default database is on port 5547.

```sh
# From backend/
.venv/bin/alembic upgrade head
.venv/bin/python -m memento.cli import ../samples/demo-pos.json
.venv/bin/pytest -q
.venv/bin/uvicorn memento.api:app --host 127.0.0.1 --port 8017

# From frontend/ in a separate terminal
npm ci
npm test
npm run build
npm run dev -- --host 127.0.0.1 --port 5177
```

Vite opens `/analytics` and proxies `/api` to port 8017 by default. Set `API_TARGET` when running the backend on another port. The project adds the PostgreSQL driver, ASGI server, locally bundled Inter font, and test libraries needed to run the requested stack and its tests.

## Sessions and POS import contract

Send a UTF-8 JSON object to the import CLI with any of the arrays below. Fields are in snake case. The [demo import](samples/demo-pos.json) exercises the format and [the Pydantic models](backend/memento/contract.py) are the schema.

Each top-level record takes an `id` and a positive integer `version` (defaults to 1). Keep IDs stable and unique within each array. IDs start with a letter or digit and may use ASCII letters, digits, periods, underscores, and hyphens with a maximum of 100 characters. Relationships use the external ID. For a correction, send the full replacement record with the same ID and a higher version. PostgreSQL appends each new version. The latest version is effective. An identical replay is a no-op for source records. A reused version with different data, a new stale version, an unknown relationship, or an invalid timestamp rolls back the whole batch. Corrections recompute alerts against current versions and retain inactive alerts and their review labels.

Use UTC RFC 3339 timestamps such as `2026-11-22T10:15:00Z`. Explicit offsets are normalized to UTC. POS timestamps drive business dates and Asia/Manila display. Send centavo fields as nonnegative JSON integers. `25000` represents ₱250.00. Send `null` for an unrecorded closing balance and `0` for a confirmed zero.

| Array | Fields besides `id` and `version` |
| --- | --- |
| `booths`, `events`, `employees` | `name` |
| `packages`, `addons` | `name`, `price_centavos` |
| `sessions` | `booth_id`, `employee_id`, optional `event_id`, `package_id`, `package_price_centavos`, optional `addons` list with `addon_id`, `unit_price_centavos`, and `quantity`, `recorded_at`, `status` (`pending`, `completed`, `void`), optional `void_approved_by` employee ID |
| `shifts` | `booth_id`, `employee_id`, `starts_at`, `ends_at` for closed shifts, `status` (`open`, `closed`), `opening_centavos`, optional `actual_centavos` |
| `payments` | `session_id`, `shift_id`, `method`, `amount_centavos`, optional `reference`, `occurred_at` of the transition, `status` (`settled`, `pending`, `failed`, `void`) |
| `refunds` | Same common fields as payments plus optional `payment_id`. `status` is `completed`, `pending`, `failed`, or `void`. Use refund completion time for completed refunds. |
| `cash_adjustments` | `shift_id`, `occurred_at`, `amount_centavos`, `direction` (`added` or `removed`), `reason`. Log cash drops and payouts as removals. |
| `channel_periods` | `method` (wallet or bank), `starts_at`, `ends_at` for closed periods, `status` (`open`, `closed`), `opening_centavos`, optional `actual_centavos`, `balance_source` (`manual` or `statement` when actual is present), optional `statement_imported` boolean |
| `wallet_adjustments` | `period_id`, `occurred_at`, `amount_centavos`, `direction` (`transfer_in`, `transfer_out`, `fee`), `reason` |
| `statement_rows` | `period_id`, `occurred_at`, `amount_centavos`, `direction` (`credit`, `debit`), `reference` |

Allowed payment methods are `cash`, `gcash`, `maya`, `bdo`, and `gotyme`. Transaction IDs distinguish two split tenders on the same session. When multiple finalized records claim the same trimmed reference within a method, the earliest POS occurrence wins, with external ID as the tie-breaker. Later claims are preserved in the raw history, excluded from financial totals, and flagged when the session is eligible for anomaly detection. Replaying the same version is distinct from sending a new transaction with the same reference.

Send historical package and add-on **unit** prices from the original POS sale. Changes to the current catalog leave those snapshots intact. The server derives the expected total from the snapshot and quantities. A client-supplied aggregate expected amount fails validation.

A shift may cross midnight. The associated shift ID determines the cash drawer, and cash refunds and adjustments belong to the shift in which they occurred. Shift and wallet periods include their start and exclude their end. The POS should send the independently counted cash or account balance in the closing record. Wallets use one shared account per method across booths. Account adjustments are separate from settled payments and refunds.

Optional statement CSV columns are `id,version,occurred_at,amount_centavos,direction,reference`. Use a stable ID per account statement row, and supply the period with `--period`. Credits match accepted payments by exact method and reference. Unmatched recorded payments, unmatched credits, and amount mismatches are separate alerts. Debits are preserved as source evidence. Import withdrawals and fees separately as wallet adjustments for the balance calculation. Import a full period statement for meaningful unmatched-payment detection. Set `statement_imported: true` for an explicitly complete but empty statement.

## Calculation and filter rules

- Net revenue uses the transaction's Manila date. It includes settled accepted payments minus completed accepted refunds, including a refund on a later date than the payment.
- Paid sessions count once at the first time the running settled balance reaches the price snapshot. Later refunds leave the historical paid count intact. A zero-price completed session counts at its recorded time if it has no settlement. Peak hours use twelve fixed two-hour windows beginning at midnight in Manila. The heatmap uses the paid hour and weekday.
- Session variance selects completed sessions by their recording date and compares the expected snapshot to lifetime accepted net payments. Void, duplicate, and other exceptions also appear in the flagged session drill-down. A variance at the exact configured tolerance is within tolerance.
- Cash and wallet recon use the shift or period closing date in Manila. Open periods use their start day and show Pending. For a booth or event selection, the app includes whole cash shifts that belong to the booth and contain the event, and whole shared wallet periods that contain a matching transaction. A combined booth and event filter on a wallet requires both on the same transaction. Balances and calculation breakdowns always represent the complete qualifying period. A statement exception with a matched POS entry follows that entry's booth and event.
- Signed closing variances retain every nonzero difference. Missing counts and balances are separate alerts. Zero expected amounts have no percentage variance. Review records are retained when a correction removes an alert from the active list.
- Configure session tolerance, warning and critical centavo cutoffs, repeat window, ML minimum history, and z-score threshold in `.env`. Repeated discrepancies within the configured window advance one severity level, up to critical.
- Isolation Forest scores only discrepant closings with sufficient earlier confirmed counts or balances, using separate cash-by-booth and wallet-by-method histories. It fits on up to 90 prior comparable closings and stores the score on the alert. The daily z-score compares a booth's net revenue to its prior 14 observed consecutive Manila dates, across events. A missing date produces insufficient history. A constant baseline has no finite z-score. Scores prioritize attention and retain all deterministic discrepancies.

## API and limits

`GET /api/analytics` accepts optional `start`, `end`, `booth`, and `event` query parameters and runs in a read-only PostgreSQL snapshot. Date ranges may span up to 366 days. Imports and detector runs use the CLI and never run from the UI. `POST /api/internal/alerts/{key}/review` only records the review outcome and notes, behind a bearer token. The local token identifies one configured reviewer. Connect this endpoint to staff identity and access controls before using it in a shared setup.

The importer validates references and serializes writes for this local integration. It recalculates the current dataset after a correction, including other periods whose history depends on that correction. High-volume POS deployments will need an incremental projection or batching strategy. Live POS transport and per-booth wallet accounts are future integrations.

Demo data includes balanced, shortage, overage, missing count, overnight and split-payment examples, refunds, underpayments, missing payments, a duplicate reference, a channel mismatch, and statement exceptions. Alerts are produced by reconciliation. Docker Compose, PostgreSQL, and the application stay local to this workspace.

## Verification results

| Check | Result |
| --- | --- |
| `docker compose up -d --build --wait` and API health through Vite | Passed |
| Demo import replay and `docker compose exec -T api python -m memento.cli reconcile --from 2026-10-30 --to 2026-11-22` | Passed. Zero duplicate revisions on replay and 18 active alerts across the demo range. |
| `docker compose exec -T api pytest -q` | 34 passed |
| `npm test` in `frontend/` | 4 passed |
| `npm run build` in `frontend/` | Passed. Vite reported a non-blocking bundle-size warning. |
| `node scripts/verify-browser.mjs` in `frontend/` | Passed at 1282 × 832 and 390 × 844. |

The first final backend run caught a missing date type import. A browser rerun caught a temporary Chrome profile cleanup race after the layout checks passed. Both were fixed and the corresponding commands passed on rerun.
