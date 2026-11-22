import argparse
import csv
from datetime import date
from pathlib import Path

from .contract import ImportBatch, StatementRow
from .db import SessionLocal
from .detection import find_alerts, persist_alerts
from .importer import import_batch, lock_writes, read_current
from .settings import settings


def csv_batch(path: Path, period_id: str) -> ImportBatch:
    with path.open(newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        columns = {"id", "version", "occurred_at", "amount_centavos", "direction", "reference"}
        if set(reader.fieldnames or ()) != columns:
            raise ValueError("CSV columns must be " + ", ".join(sorted(columns)))
        rows = [
            StatementRow(
                **{key: row[key] for key in ("id", "occurred_at", "direction", "reference")},
                version=int(row["version"]),
                amount_centavos=int(row["amount_centavos"]),
                period_id=period_id,
            )
            for row in reader
        ]
    return ImportBatch(statement_rows=rows)


def main():
    parser = argparse.ArgumentParser(description="Import Memento POS data")
    commands = parser.add_subparsers(dest="command", required=True)
    load = commands.add_parser("import")
    load.add_argument("path", type=Path)
    statement = commands.add_parser("import-statement")
    statement.add_argument("path", type=Path)
    statement.add_argument("--period", required=True)
    detect = commands.add_parser("reconcile")
    detect.add_argument("--from", dest="start", type=date.fromisoformat, required=True)
    detect.add_argument("--to", dest="end", type=date.fromisoformat, required=True)
    args = parser.parse_args()
    try:
        config = settings()
        if args.command == "reconcile":
            if args.start > args.end:
                raise ValueError("Start date must be on or before end date.")
            with SessionLocal.begin() as db:
                lock_writes(db)
                active = persist_alerts(db, find_alerts(read_current(db), config), args.start, args.end)
            print(f"Reconciled {args.start} to {args.end}: {active} active alert(s).")
            return
        batch = (
            ImportBatch.model_validate_json(args.path.read_bytes())
            if args.command == "import"
            else csv_batch(args.path, args.period)
        )
        with SessionLocal.begin() as db:
            inserted, current = import_batch(db, batch)
            active = persist_alerts(db, find_alerts(current, config))
        print(f"Imported {inserted} new revision(s). Reconciled {active} active alert(s).")
    except (ValueError, OSError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
