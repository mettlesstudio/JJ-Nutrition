"""Binary-safe, plaintext-free encrypted backup pipeline for JJ Nutrition.

Pipes pg_dump directly into `age` using raw OS binary pipes (Python subprocess),
avoiding Windows PowerShell 5.1 binary mangling AND avoiding any plaintext dump
files on disk. Independently checks BOTH pg_dump and age exit codes.
"""
from __future__ import annotations

import hashlib
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path


def run_piped_backup(pg_dump_args: list[str], age_pub_key: str, out_file: Path) -> None:
    if out_file.exists():
        out_file.unlink()

    dump_proc = subprocess.Popen(
        pg_dump_args,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    age_proc = subprocess.Popen(
        ["age", "-r", age_pub_key, "-o", str(out_file)],
        stdin=dump_proc.stdout,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    # Allow dump_proc to receive SIGPIPE if age exits early
    assert dump_proc.stdout is not None
    dump_proc.stdout.close()

    _, age_err = age_proc.communicate()
    _, dump_err = dump_proc.communicate()

    dump_rc = dump_proc.returncode
    age_rc = age_proc.returncode

    if dump_rc != 0 or age_rc != 0:
        if out_file.exists():
            out_file.unlink()
        raise RuntimeError(
            f"Backup FAILED for {out_file.name}: pg_dump rc={dump_rc}, age rc={age_rc}\n"
            f"pg_dump stderr: {dump_err.decode(errors='replace').strip()}\n"
            f"age stderr: {age_err.decode(errors='replace').strip()}"
        )

    if not out_file.exists() or out_file.stat().st_size == 0:
        raise RuntimeError(f"Backup FAILED: {out_file.name} is empty.")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    if len(sys.argv) != 3:
        print("Usage: python run_encrypted_backup.py <age1_public_key> <output_dir>")
        return 2

    age_pub_key = sys.argv[1].strip()
    if not re.fullmatch(r"age1[0-9a-z]{50,}", age_pub_key):
        print("ERROR: Invalid age public key (expected format: age1...).")
        return 2

    if not shutil.which("pg_dump") or not shutil.which("age"):
        print("ERROR: Both pg_dump and age must be installed on PATH.")
        return 2

    env_path = Path(r"c:\Users\Kathik\Desktop\JJ\backend\.env.production")
    db_url = [
        l.strip().split("=", 1)[1].strip().strip('"').strip("'")
        for l in env_path.read_text().splitlines()
        if l.strip().startswith("PROD_DATABASE_URL=")
    ][0]
    assert "ankrvimgawrooldkwhad" in db_url, "ABORT: Target project is not ankrvimgawrooldkwhad!"
    pg_url = (
        db_url.replace("postgresql+psycopg://", "postgresql://")
        .replace("postgresql+asyncpg://", "postgresql://")
    )

    out_dir = Path(sys.argv[2])
    out_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H%M%SZ")

    targets = [
        (
            out_dir / f"jjn-prod-public-{ts}.dump.age",
            ["pg_dump", "--format=custom", "--no-owner", "--schema=public", f"--dbname={pg_url}"],
        ),
        (
            out_dir / f"jjn-prod-storage-meta-{ts}.dump.age",
            [
                "pg_dump",
                "--format=custom",
                "--no-owner",
                "--schema=storage",
                "--table=storage.buckets",
                "--table=storage.objects",
                f"--dbname={pg_url}",
            ],
        ),
    ]

    manifest_lines: list[str] = []
    for out_file, args in targets:
        print(f"Exporting & encrypting -> {out_file.name} ...")
        run_piped_backup(args, age_pub_key, out_file)
        digest = sha256_file(out_file)
        size = out_file.stat().st_size
        print(f"OK: {out_file.name} ({size} bytes, sha256={digest})")
        manifest_lines.append(f"{digest}  {out_file.name}")

    manifest_path = out_dir / f"jjn-prod-{ts}.sha256"
    manifest_path.write_text("\n".join(manifest_lines) + "\n", encoding="utf-8")
    print(f"Checksum manifest written: {manifest_path.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
