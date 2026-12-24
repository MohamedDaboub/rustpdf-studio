"""Compile all shipped templates against only the bundled Tectonic resources."""
from pathlib import Path
import hashlib
import json
import os
import re
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1] / "src-tauri"
pack = json.loads((root / "resources/engines.json").read_text())["latex"]
source = (root / "src/modules/latex/templates.rs").read_text(encoding="utf-8")
templates = re.findall(r'id: "([^"]+)",.*?source: r#"(.*?)"#,', source, re.S)
assert len(templates) == 12
with tempfile.TemporaryDirectory(prefix="Studio TeX é ") as work:
    folder = Path(work)
    archive = folder / "latex.zip"
    with archive.open("wb") as stream:
        for i in range(len(pack["sizes"])):
            name = f"latex-{pack['sha256'][:16]}.{i:03}"
            stream.write((root / "resources/engines" / name).read_bytes())
    with archive.open("rb") as stream:
        assert hashlib.file_digest(stream, "sha256").hexdigest() == pack["sha256"]
    with zipfile.ZipFile(archive) as z:
        z.extractall(folder)
    env = dict(os.environ, PATH=str(folder), FONTCONFIG_FILE=str(folder / "fonts.conf"),
               TECTONIC_CACHE_DIR=str(folder / "cache"), openin_any="p",
               HTTP_PROXY="http://127.0.0.1:1", HTTPS_PROXY="http://127.0.0.1:1")
    failures = []
    for name, body in templates:
        d = folder / name
        d.mkdir()
        (d / "document.tex").write_text(body, encoding="utf-8")
        result = subprocess.run(
            [folder / "tectonic.exe", "-X", "compile", "--bundle",
             (folder / "bundle.zip").as_uri(), "--only-cached", "--untrusted",
             "document.tex", "--outdir", d], env=env, cwd=d, capture_output=True, timeout=120)
        if result.returncode or not (d / "document.pdf").is_file():
            print(name, result.stderr.decode(errors="replace")[-500:])
            failures.append(name)
        else:
            print(name, (d / "document.pdf").stat().st_size)
    if failures:
        raise SystemExit(f"Échecs : {failures}")
