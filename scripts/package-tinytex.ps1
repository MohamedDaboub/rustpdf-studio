# Builder only: Python 3 and 7-Zip. Extract upstream SFX archives as data.
param(
    [string]$Cache = (Join-Path ([IO.Path]::GetTempPath()) 'rustpdf-tinytex-2026.12.04'),
    [string]$Destination = (Join-Path $PSScriptRoot '../src-tauri/resources/tinytex-win-x64.zip'),
    [string]$SevenZip = '7z.exe'
)
$ErrorActionPreference = 'Stop'
@'
from pathlib import Path
import hashlib
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

cache, destination = map(Path, sys.argv[1:3])
cache.mkdir(parents=True, exist_ok=True)
destination.parent.mkdir(parents=True, exist_ok=True)
release = 'https://github.com/rstudio/tinytex-releases/releases/download/v2026.12.04/'

def extract(target, name, upstream, digest, *filters):
    source = cache / name
    if not source.exists():
        urllib.request.urlretrieve(release + upstream, source)
    if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
        raise ValueError('Unexpected SHA256 for ' + str(source))
    subprocess.run([sys.argv[3], 'x', '-y', '-o' + str(target), str(source), *filters], check=True)

with tempfile.TemporaryDirectory() as work:
    root = Path(work) / 'TinyTeX'
    extract(work, 'tinytex.exe', 'TinyTeX-1-windows-v2026.12.04.exe',
            '2b2293bfbdf03557b5a680f32a6aaee7f35ec9653a776c4e215522b83155e8c0')
    # Keep upstream formats with French hyphenation patterns preloaded. This
    # avoids running fmtutil, tlmgr or any machine-wide installer on first use.
    extract(work, 'tinytex-full.exe', 'TinyTeX-windows-v2026.12.04.exe',
            '4637f6112755e605ff26c2144e64b3e2642148d9d294838e493ab812c047811b',
            '-ir!french.ldf', '-ir!french3.ldf', '-ir!frenchb.lua', '-ir!scalefnt.sty',
            '-ir!pdflatex.fmt', '-ir!xelatex.fmt', '-ir!hyph-fr.tex', '-ir!loadhyph-fr.tex')
    for path in ('bin/windows/pdflatex.exe', 'bin/windows/xelatex.exe',
                 'texmf-dist/tex/generic/babel-french/french.ldf', 'LICENSE.TL', 'LICENSE.CTAN'):
        if not (root / path).is_file():
            raise FileNotFoundError(path)
    # Rebuild the portable filename database with the additional packages.
    dist = root / 'texmf-dist'
    entries = ['% ls-R -- filename database for kpathsea; do not change this line.']
    for directory in [dist] + sorted(d for d in dist.rglob('*') if d.is_dir()):
        rel = './' if directory == dist else './' + directory.relative_to(dist).as_posix()
        entries.extend(['', rel + ':', *sorted(p.name for p in directory.iterdir())])
    (dist / 'ls-R').write_bytes(('\n'.join(entries) + '\n').encode())
    (root / 'NOTICE.txt').write_bytes(b"""TinyTeX-1 for Windows x64, with French language files and pdfLaTeX
and XeLaTeX formats from TinyTeX, release v2026.12.04.
https://github.com/rstudio/tinytex-releases/releases/tag/v2026.12.04
TeX Live package licensing: LICENSE.TL, LICENSE.CTAN and individual files.
Sources: https://ctan.org/ and https://www.tug.org/texlive/
""")
    with zipfile.ZipFile(destination, 'w') as archive:
        for path in sorted(p for p in root.rglob('*') if p.is_file()):
            info = zipfile.ZipInfo(path.relative_to(root).as_posix())
            info.create_system = 0
            archive.writestr(info, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=5)
print(destination, destination.stat().st_size, 'bytes')
'@ | python -X utf8 - $Cache $Destination $SevenZip
if ($LASTEXITCODE -ne 0) { throw 'TinyTeX packaging failed' }
