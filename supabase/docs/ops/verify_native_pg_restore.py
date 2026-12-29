r"""Zero-Docker isolated native PostgreSQL 18 restore verification for JJ Nutrition.

- Uses native Windows binaries in C:\Program Files\PostgreSQL\18\bin\.
- Creates a unique temporary data directory with scram-sha-256 auth and an
  ephemeral random password, bound strictly to 127.0.0.1 on an unused port.
- Never uses capture_output=True with pg_ctl.exe (prevents Windows pipe-inheritance
  deadlock); redirects server output via `-l pg.log` and polls `pg_isready.exe`.
- Streams `age -d` directly into `pg_restore.exe` via raw OS binary pipes
  (zero plaintext dump files written to disk).
- Always stops the temporary server and deletes its data directory in `finally:`.
"""
from __future__ import annotations

import os
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

PG_BIN = Path(r"C:\Users\Kathik\.gemini\antigravity\brain\47c47b66-34f1-4d0f-bf6b-e84f7d303de4\scratch\pg17\pgsql\bin")
INITDB = str(PG_BIN / "initdb.exe")
PG_CTL = str(PG_BIN / "pg_ctl.exe")
PG_ISREADY = str(PG_BIN / "pg_isready.exe")
PSQL = str(PG_BIN / "psql.exe")
PG_RESTORE = str(PG_BIN / "pg_restore.exe")

SCRATCH = Path(r"C:\Users\Kathik\.gemini\antigravity\brain\47c47b66-34f1-4d0f-bf6b-e84f7d303de4\scratch")
BACKUP_DIR = SCRATCH / "backups"
BOOTSTRAP_SQL = SCRATCH / "bootstrap_supabase_roles.sql"


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _drain(stream, buf: list[bytes]) -> None:
    try:
        while True:
            chunk = stream.read(4096)
            if not chunk:
                break
            buf.append(chunk)
    except Exception:
        pass
    finally:
        try:
            stream.close()
        except Exception:
            pass


def wait_for_pg(port: int, log_file: Path, timeout_s: int = 30) -> None:
    deadline = time.time() + timeout_s
    attempt = 0
    while time.time() < deadline:
        attempt += 1
        r = subprocess.run(
            [PG_ISREADY, "-h", "127.0.0.1", "-p", str(port)],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=10,
        )
        if r.returncode == 0:
            log(f"PostgreSQL ready on 127.0.0.1:{port} (attempt {attempt}).")
            return
        time.sleep(0.5)
    pg_log = log_file.read_text(errors="replace") if log_file.exists() else "(no pg.log)"
    raise RuntimeError(f"Timed out waiting for PostgreSQL on 127.0.0.1:{port}.\npg.log:\n{pg_log}")


def run_psql(port: int, password: str, sql: str | None = None, sql_bytes: bytes | None = None, timeout: int = 30) -> str:
    env = os.environ.copy()
    env["PGPASSWORD"] = password
    cmd = [PSQL, "-h", "127.0.0.1", "-p", str(port), "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"]
    if sql is not None:
        cmd += ["-Atc", sql]
        r = subprocess.run(cmd, env=env, stdin=subprocess.DEVNULL, capture_output=True, timeout=timeout)
    else:
        r = subprocess.run(cmd, env=env, input=sql_bytes, capture_output=True, timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(f"psql failed (rc={r.returncode}): {r.stderr.decode(errors='replace').strip()}")
    return r.stdout.decode(errors="replace").strip()


def stream_decrypt_into_pg_restore(age_file: Path, key_file: Path, port: int, password: str, timeout_s: int = 90) -> None:
    env = os.environ.copy()
    env["PGPASSWORD"] = password

    age_proc = subprocess.Popen(
        ["age", "-d", "-i", str(key_file), str(age_file)],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    restore_proc = subprocess.Popen(
        [
            PG_RESTORE,
            "--no-owner",
            "--exit-on-error",
            "-h", "127.0.0.1",
            "-p", str(port),
            "-U", "postgres",
            "-d", "postgres",
        ],
        stdin=age_proc.stdout,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env=env,
    )
    assert age_proc.stdout is not None
    age_proc.stdout.close()

    age_err_buf: list[bytes] = []
    res_out_buf: list[bytes] = []
    res_err_buf: list[bytes] = []
    threads = [
        threading.Thread(target=_drain, args=(age_proc.stderr, age_err_buf), daemon=True),
        threading.Thread(target=_drain, args=(restore_proc.stdout, res_out_buf), daemon=True),
        threading.Thread(target=_drain, args=(restore_proc.stderr, res_err_buf), daemon=True),
    ]
    for t in threads:
        t.start()

    try:
        res_rc = restore_proc.wait(timeout=timeout_s)
        age_rc = age_proc.wait(timeout=15)
    except subprocess.TimeoutExpired:
        restore_proc.kill()
        age_proc.kill()
        raise RuntimeError(f"Timed out restoring {age_file.name} after {timeout_s}s.")
    finally:
        for t in threads:
            t.join(timeout=5)

    age_err = b"".join(age_err_buf).decode(errors="replace").strip()
    res_err = b"".join(res_err_buf).decode(errors="replace").strip()
    if age_rc != 0 or res_rc != 0:
        raise RuntimeError(
            f"Restore FAILED for {age_file.name}: age rc={age_rc}, pg_restore rc={res_rc}\n"
            f"age stderr: {age_err}\n"
            f"pg_restore stderr: {res_err}"
        )
    log(f"OK: Restored {age_file.name} (age rc=0, pg_restore rc=0)")


def main() -> int:
    key_path_str = (
        sys.argv[1]
        if len(sys.argv) > 1
        else input("Enter path to your local age private key file: ")
    ).strip().strip('"')
    key_file = Path(key_path_str)
    if not key_file.is_file():
        log("ERROR: Key file not found.")
        return 2

    pub_dump = sorted(BACKUP_DIR.glob("jjn-prod-public-*.dump.age"))[-1]
    storage_dump = sorted(BACKUP_DIR.glob("jjn-prod-storage-meta-*.dump.age"))[-1]
    log(f"Using existing encrypted backups:\n  - {pub_dump.name}\n  - {storage_dump.name}")

    port = pick_free_port()
    password = secrets.token_urlsafe(24)
    tmp_root = Path(tempfile.mkdtemp(prefix="jjn_restore_verify_"))
    data_dir = tmp_root / "pgdata"
    pw_file = tmp_root / "pgpw.txt"
    log_file = tmp_root / "pg.log"
    started = False

    try:
        pw_file.write_text(password, encoding="utf-8")
        log(f"Initializing isolated native PostgreSQL 17.12 cluster (127.0.0.1:{port})...")
        r = subprocess.run(
            [
                INITDB,
                "-D", str(data_dir),
                "-U", "postgres",
                "--auth=scram-sha-256",
                f"--pwfile={pw_file}",
                "--encoding=UTF8",
                "--locale=C",
            ],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            timeout=60,
        )
        pw_file.unlink(missing_ok=True)
        if r.returncode != 0:
            raise RuntimeError(f"initdb failed: {r.stderr.decode(errors='replace').strip()}")
        log("Cluster initialized.")

        # CRITICAL: Do NOT pass capture_output=True to pg_ctl.exe on Windows!
        # The detached postgres.exe child inherits pipe handles and causes a permanent hang.
        log(f"Starting temporary PostgreSQL server on 127.0.0.1:{port} (logging to pg.log)...")
        s = subprocess.run(
            [
                PG_CTL,
                "-D", str(data_dir),
                "-l", str(log_file),
                "-o", f"-h 127.0.0.1 -p {port}",
                "-w",
                "-t", "30",
                "start",
            ],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            close_fds=True,
            timeout=40,
        )
        if s.returncode != 0:
            pg_log = log_file.read_text(errors="replace") if log_file.exists() else "(no pg.log)"
            raise RuntimeError(f"pg_ctl start failed (rc={s.returncode}).\npg.log:\n{pg_log}")
        started = True

        wait_for_pg(port, log_file, timeout_s=30)

        log("Bootstrapping Supabase roles, schemas, and extensions...")
        run_psql(port, password, sql_bytes=BOOTSTRAP_SQL.read_bytes(), timeout=30)
        log("Bootstrap complete.")

        log("Dropping empty default 'public' schema on disposable temp DB (archive creates it)...")
        run_psql(port, password, "DROP SCHEMA public;", timeout=15)

        log("Restoring public schema (data + grants + RLS + RPCs)...")
        stream_decrypt_into_pg_restore(pub_dump, key_file, port, password, timeout_s=90)

        log("Restoring storage metadata (buckets + objects)...")
        stream_decrypt_into_pg_restore(storage_dump, key_file, port, password, timeout_s=90)

        print("\n=== ISOLATED NATIVE RESTORE VERIFICATION ===", flush=True)
        print("PUBLIC_TABLE_COUNT:", run_psql(port, password, "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'"), flush=True)
        print("RLS_ENABLED_TABLES:", run_psql(port, password, "SELECT COUNT(*) FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity=true"), flush=True)
        print("SERVICE_ROLE_GRANTS:", run_psql(port, password, "SELECT COUNT(*) FROM information_schema.role_table_grants WHERE table_schema='public' AND grantee='service_role'"), flush=True)
        print("ANON_AUTH_GRANTS:", run_psql(port, password, "SELECT COUNT(*) FROM information_schema.role_table_grants WHERE table_schema='public' AND grantee IN ('anon','authenticated')"), flush=True)
        print("RPCS_PRESENT:", run_psql(port, password, "SELECT string_agg(routine_name, ',' ORDER BY routine_name) FROM information_schema.routines WHERE routine_schema='public' AND routine_name IN ('check_rate_limit','claim_outbox_tasks','create_booking_hold_tx')"), flush=True)
        print("STORAGE_BUCKETS:", run_psql(port, password, "SELECT string_agg(name || ':' || public::text, ',' ORDER BY name) FROM storage.buckets"), flush=True)
        print("STORAGE_OBJECTS_COUNT:", run_psql(port, password, "SELECT COUNT(*) FROM storage.objects"), flush=True)
        print("ROW_COUNTS_KEY_TABLES:", run_psql(port, password, "SELECT 'availability_rules='||(SELECT COUNT(*) FROM public.availability_rules)||', consultation_types='||(SELECT COUNT(*) FROM public.consultation_types)||', agreement_versions='||(SELECT COUNT(*) FROM public.agreement_versions)||', bookings='||(SELECT COUNT(*) FROM public.bookings)"), flush=True)
        print("ISOLATED_RESTORE_VERIFICATION: PASS", flush=True)
        return 0
    except Exception as exc:
        log(f"ERROR: {exc}")
        return 1
    finally:
        if started:
            log("Stopping temporary PostgreSQL server...")
            subprocess.run(
                [PG_CTL, "-D", str(data_dir), "-m", "immediate", "-w", "stop"],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                close_fds=True,
                timeout=30,
            )
        pw_file.unlink(missing_ok=True)
        log("Removing temporary data directory...")
        shutil.rmtree(tmp_root, ignore_errors=True)
        log("Cleanup complete.")


if __name__ == "__main__":
    raise SystemExit(main())
