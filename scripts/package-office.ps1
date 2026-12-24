param([string]$SourceDir)
$ErrorActionPreference = 'Stop'
if (!$SourceDir) {
    $tmp = (New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid()))).FullName
    $msi = "$tmp\LibreOffice_26.8.4_Win_x86-64.msi"
    curl.exe -fsSL "https://download.documentfoundation.org/libreoffice/stable/26.8.4/win/x86_64/LibreOffice_26.8.4_Win_x86-64.msi" -o $msi
    if ((Get-FileHash $msi).Hash -ne 'EE44CBDB322E78EB730CCC4F6A3363443F71918B8AC7970DD3297A44DA4588DB' -or (Get-AuthenticodeSignature $msi).Status -ne 'Valid') {throw 'MSI invalide'}
    curl.exe -fsSL https://github.com/activescott/lessmsi/releases/download/v2.12.9/lessmsi-v2.12.9.zip -o "$tmp\tools.zip"
    if ((Get-FileHash "$tmp\tools.zip").Hash -ne '5b4e187e74b184ad3a63ccf06c3d17dae2b8c4b6c298a996dbd51a9f6db29d21') {throw 'lessmsi invalide'}
    Expand-Archive "$tmp\tools.zip" "$tmp\tools"
    & "$tmp\tools\lessmsi.exe" x $msi "$tmp\extract\" | Out-Null
    if ($LASTEXITCODE) {throw 'Extraction impossible'}
    $SourceDir = "$tmp\extract\SourceDir"
}
$lo = "$SourceDir\LibreOffice"
Copy-Item "$SourceDir\System64\*.dll" "$lo\program\"
$profile = [uri]::new((Join-Path $env:TEMP ([guid]::NewGuid()))).AbsoluteUri
'RustPDF Studio' | Set-Content "$SourceDir\sample.txt"
& "$lo\program\soffice.com" "-env:UserInstallation=$profile" --headless --convert-to pdf --outdir $SourceDir "$SourceDir\sample.txt"
if (!(Test-Path "$SourceDir\sample.pdf")) {throw 'Conversion impossible'}
# Keep headless conversion components and the three application languages.
@'
from pathlib import Path
import re,sys,zipfile
source, dest = map(Path, sys.argv[1:])
with zipfile.ZipFile(dest, 'w', compression=zipfile.ZIP_DEFLATED) as z:
    for path in sorted(source.rglob('*')):
        if not path.is_file():
            continue
        name = path.relative_to(source).as_posix()
        if name.startswith('help/'):
            continue
        lang = re.match(r'(?:program/resource/|share/extensions/dict-)([a-z]+)(?:[_/-])',name)
        if lang and lang[1] not in {'ar','fr','en'}:
            continue
        z.write(path, name)
'@ | python -X utf8 - $lo "$PSScriptRoot\..\src-tauri\resources\office-win-x64.zip"
if ($LASTEXITCODE) {throw 'Compression LibreOffice impossible'}
