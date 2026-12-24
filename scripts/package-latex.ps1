# Build time only: Python 3.11+ with requests. No Python or network needed at runtime.
param(
    [string]$Cache = (Join-Path ([IO.Path]::GetTempPath()) 'rustpdf-tectonic-0.17.0'),
    [string]$Destination = (Join-Path $PSScriptRoot '../src-tauri/resources/latex-win-x64.zip')
)
$ErrorActionPreference = 'Stop'
@'
import concurrent.futures
import gzip
import hashlib
import io
import re
import sys
import tarfile
import time
import zipfile
from pathlib import Path

import requests

cache, destination = map(Path, sys.argv[1:])
chunks = cache / 'chunks'
chunks.mkdir(parents=True, exist_ok=True)
destination.parent.mkdir(parents=True, exist_ok=True)
source = 'https://data1b.fullyjustified.net/tlextras-2022.0r0.tar'
engine = 'https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%400.17.0/tectonic-0.17.0-x86_64-pc-windows-msvc.zip'
license_url = 'https://raw.githubusercontent.com/tectonic-typesetting/tectonic/tectonic%400.17.0/LICENSE'

def download(url, **kwargs):
    response = requests.get(url, timeout=90, **kwargs)
    response.raise_for_status()
    return response.content

def checked(name, digest, get_bytes):
    path = cache / name
    data = path.read_bytes() if path.exists() else get_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f'Unexpected SHA256 for {name}')
    if not path.exists():
        path.write_bytes(data)
    return data

binary = checked('engine.zip', 'f61ce51f0b0ade1015b7de7ef368541c5424e9756ecbd0d7af97d6d48030845f',
                 lambda: download(engine))
licenses = {'LICENSE.tectonic': checked('LICENSE.tectonic',
    '814a258f76e420b25cb3c07172eb2b3956f34cefbf0a650413b78e65c425f306', lambda: download(license_url))}

def tex_license(name):
    installer = download('https://mirrors.ctan.org/systems/texlive/tlnet/install-tl-unx.tar.gz')
    with tarfile.open(fileobj=io.BytesIO(installer)) as archive:
        member = next(m for m in archive if m.isfile() and m.name.endswith('/' + name))
        return archive.extractfile(member).read()

for name, sha in [('LICENSE.TL', '8147ff504e6d7d89a7c42d5c3dfbaa8705ad17f72c82a5c1bce5f4f0ee8b2fb7'),
                  ('LICENSE.CTAN', '380d83c62ec2ae91617b42739699676f23446039f2f88fa092da47e0c49f1eae')]:
    licenses[name] = checked(name, sha, lambda: tex_license(name))

index = checked('tex.index', '0fb434b0fa5fdebea7f767ed9c31939c99a780d6f95cd3f540aae55910bb5697',
                lambda: gzip.decompress(download(source + '.index.gz')))
# In this pinned index the initial 350 MB cover macro packages, classes and
# hyphenation patterns. Keep the principal font families and conversion tables.
fonts = re.compile(r'(?:pzdr|uzdr|psyr|usyr|dingbat|cm|lm|msam|msbm|rsfs|wasy|lasy|euf|eus|eur|stmary|line|lcircle|dummy|manfnt|lat(in)?modern|texgyre|ec|tc)[-a-zA-Z0-9_]*\.(?:otf|pfb|tfm|enc|vf)')
files, segments = [], []
for line in index.decode().splitlines():
    name, offset, length = line.rsplit(' ', 2)
    start, size = int(offset), int(length)
    if (start < 350000000 or fonts.fullmatch(name) or name.endswith(('.tec', '.map'))
            or name in ('lppl.txt', 'LICENSE.OFL', 'SHA256SUM', 'pdfglyphlist.txt', 'texglyphlist.txt', 'glyphlist.txt')):
        files.append((name, start, size))
        if not segments or start - segments[-1][0] > 6000000 or start - segments[-1][1] > 250000:
            segments.append([start, start + size])
        else:
            segments[-1][1] = start + size

def fetch(segment):
    start, end = segment
    out = chunks / str(start)
    if out.exists() and out.stat().st_size == end - start:
        return
    for attempt in range(5):
        try:
            data = download(source, headers={'Range': f'bytes={start}-{end-1}'})
            if len(data) != end - start:
                raise ValueError('Unexpected TAR range size')
            out.write_bytes(data)
            return
        except (requests.RequestException, ValueError):
            if attempt == 4:
                raise
            time.sleep(2)

with concurrent.futures.ThreadPoolExecutor(6) as pool:
    list(pool.map(fetch, segments))

def add(archive, name, data):
    info = zipfile.ZipInfo(name)
    info.create_system = 0
    archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=5)

digest = hashlib.sha256()
bundle = cache / 'bundle.zip'
with zipfile.ZipFile(bundle, 'w') as archive:
    it = iter(segments)
    end = -1
    for name, start, length in files:
        if name == 'SHA256SUM':
            continue
        if start >= end:
            offset, end = next(it)
            raw = (chunks / str(offset)).read_bytes()
        data = raw[start-offset:start-offset+length]
        digest.update(name.encode() + b'\x00' + hashlib.sha256(data).digest())
        add(archive, name, data)
    if digest.hexdigest() != '58bc41da12b3dce6844a86d2295be64bd134481423fc927bf001a5554661f876':
        raise ValueError('Unexpected TeX resource digest. Rebuild with a fresh -Cache directory.')
    add(archive, 'SHA256SUM', digest.hexdigest().encode() + b'\n')

notice = f"""Tectonic 0.17.0 x86_64-pc-windows-msvc
{engine}
Source: https://github.com/tectonic-typesetting/tectonic/tree/tectonic%400.17.0
Offline TeX resources: selected unmodified files from TeX Live / Tectonic
{source}
Each package retains its own copyright and license; see LICENSE.TL,
LICENSE.CTAN, package headers and lppl.txt inside bundle.zip.
Sources and package information: https://ctan.org/ and
https://ftp.math.utah.edu/pub/tex/historic/systems/texlive/2022/
"""
with zipfile.ZipFile(io.BytesIO(binary)) as release, zipfile.ZipFile(destination, 'w') as archive:
    add(archive, 'tectonic.exe', release.read('tectonic.exe'))
    add(archive, 'bundle.zip', bundle.read_bytes())
    add(archive, 'fonts.conf', b'<fontconfig></fontconfig>\n')
    add(archive, 'NOTICE.txt', notice.encode())
    for name, data in licenses.items():
        add(archive, name, data)
print(destination, destination.stat().st_size, 'bytes')
'@ | python -X utf8 - $Cache $Destination
if ($LASTEXITCODE -ne 0) { throw 'Tectonic packaging failed' }
