"""Build Windows resource chunks and the index compiled into RustPDF Studio."""
from pathlib import Path
import zipfile
import hashlib
import json

root = Path(__file__).resolve().parents[1] / "src-tauri/resources"
out = root / "engines"
out.mkdir(exist_ok=True)
index = {}
files = set()
for key, version in (("gs", "10.07.1"), ("ffmpeg", "9.1"), ("office", "26.8.4"), ("latex", "0.17.0"), ("tinytex", "2026.12.04")):
    archive = root / f"{key}-win-x64.zip"
    if not zipfile.is_zipfile(archive):
        raise ValueError(f"Invalid archive for {key}")
    with archive.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
        stream.seek(0)
        sizes = []
        while chunk := stream.read(80 * 1024**2):
            part = out / f"{key}-{digest[:16]}.{len(sizes):03}"
            files.add(part)
            part.write_bytes(chunk)
            sizes.append(len(chunk))
        if not sizes:
            raise ValueError(f"Empty archive for {key}")
        index[key] = dict(version=version, sha256=digest, sizes=sizes)
for old in out.glob("*-????????????????.[0-9][0-9][0-9]"):
    if old not in files and old.name.split("-")[0] in index:
        old.unlink()
(root / "engines.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
