"""PostgreSQL temporal opt-in para pruebas, sin Docker ni conexiones heredadas."""
import os
import socket
import subprocess
import tempfile
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def isolated_postgres():
    bin_dir = Path(os.environ["NURA_TEST_POSTGRES_BIN"])
    suffix = ".exe" if os.name == "nt" else ""
    initdb = bin_dir / ("initdb" + suffix)
    pg_ctl = bin_dir / ("pg_ctl" + suffix)
    if not initdb.is_file() or not pg_ctl.is_file():
        raise RuntimeError("NURA_TEST_POSTGRES_BIN debe contener initdb y pg_ctl.")
    with tempfile.TemporaryDirectory(prefix="nura-postgres-test-", dir=os.environ.get("NURA_TEST_TMPDIR")) as folder:
        root = Path(folder)
        data = root / "data"
        password = "prueba-desechable"
        password_file = root / "synthetic-password.txt"
        password_file.write_text(password, encoding="utf-8")
        subprocess.run([str(initdb), "-D", str(data), "-U", "admin", "-A", "scram-sha-256",
                        "--pwfile", str(password_file), "--encoding=UTF8", "--locale-provider=icu", "--icu-locale=es"],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=120)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        try:
            subprocess.run([str(pg_ctl), "-D", str(data), "-l", str(root / "postgres.log"), "-w",
                            "-o", f"-h 127.0.0.1 -p {port} -F", "start"], check=True,
                           # Windows: el postmaster hereda handles. PIPE dejaría
                           # communicate esperando EOF mientras el servidor viva.
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
            yield dict(host="127.0.0.1", port=str(port), user="admin", password=password)
        finally:
            if (data / "postmaster.pid").exists():
                subprocess.run([str(pg_ctl), "-D", str(data), "-w", "stop", "-m", "immediate"],
                               check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
