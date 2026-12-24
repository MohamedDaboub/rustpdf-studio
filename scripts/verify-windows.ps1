# Read-only verification of the full three-part Windows release, after packaging.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$release = Join-Path $root 'src-tauri/target/release'
$version = (Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Version incorrecte.' }

$exe = Get-Item -LiteralPath (Join-Path $release 'rustpdf-studio.exe')
$msi = Get-Item -LiteralPath (Join-Path $release "bundle/msi/RustPDF Studio_${version}_x64_en-US.msi")
$zip = Get-Item -LiteralPath (Join-Path $release "bundle/portable/RustPDF.Studio_${version}_windows-x64-portable.zip")
if ($exe.VersionInfo.ProductVersion -ne $version) { throw 'Version EXE inattendue.' }
node (Join-Path $PSScriptRoot 'verify-embedded-ocr.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Verification OCR en echec.' }

$installer = New-Object -ComObject WindowsInstaller.Installer
$database = $installer.OpenDatabase($msi.FullName, 0)
$view = $database.OpenView("SELECT Value FROM Property WHERE Property='ProductVersion'")
try {
    [void]$view.Execute()
    if ($view.Fetch().StringData(1) -ne $version) { throw 'Version du MSI inattendue.' }
} finally {
    [void]$view.Close()
}
# WiX normally records hashes of unversioned resources in MsiFileHash.
# Compare these when present in addition to the portable SHA-256 checks.
$hashes = @{}
$tables = $database.OpenView("SELECT Name FROM _Tables WHERE Name='MsiFileHash'")
try {
    [void]$tables.Execute()
    if ($tables.Fetch()) {
        $rows = $database.OpenView("SELECT File_, HashPart1, HashPart2, HashPart3, HashPart4 FROM MsiFileHash")
        try {
            [void]$rows.Execute()
            while ($row = $rows.Fetch()) {
                $hashes[$row.StringData(1)] = 2..5 | ForEach-Object { $row.IntegerData($_) }
            }
        } finally { [void]$rows.Close() }
    }
} finally { [void]$tables.Close() }
$dirs = $database.OpenView("SELECT Directory, Directory_Parent, DefaultDir FROM Directory")
$engineDirs = @()
try {
    [void]$dirs.Execute()
    while ($row = $dirs.Fetch()) {
        if ($row.StringData(2) -eq 'INSTALLDIR' -and $row.StringData(3).Split('|')[-1] -eq 'engines') {
            $engineDirs += $row.StringData(1)
        }
    }
} finally { [void]$dirs.Close() }
$files = $database.OpenView("SELECT File.FileName, File.FileSize, File.Version, File.File, Component.Directory_ FROM File, Component WHERE File.Component_ = Component.Component")
$segments = @{}
foreach ($part in Get-ChildItem -LiteralPath (Join-Path $root 'src-tauri/resources/engines') -File) {
    $segments[$part.Name] = $part
}
try {
    [void]$files.Execute()
    $found = $false
    while ($row = $files.Fetch()) {
        $name = $row.StringData(1).Split('|')[-1]
        if ($name -match '^(ffmpeg|gs|office|latex|tinytex)-') {
            if ($row.StringData(5) -notin $engineDirs) { throw "Dossier MSI incorrect : $name" }
            $part = $segments[$name]
            if (!$part -or $part.Length -ne $row.IntegerData(2)) { throw "Segment MSI inattendu ou tronque : $name" }
            if ($hashes.Count) {
                $record = $installer.FileHash($part.FullName, 0)
                $expected = 1..4 | ForEach-Object { $record.IntegerData($_) }
                if (($expected -join ',') -ne ($hashes[$row.StringData(4)] -join ',')) {
                    throw "Empreinte MSI incorrecte : $name"
                }
            }
            $segments.Remove($name)
        }
        if ($name -ne $exe.Name) { continue }
        if ($row.StringData(5) -ne 'INSTALLDIR') { throw 'Dossier du programme incorrect.' }
        if ($row.IntegerData(2) -ne $exe.Length -or $row.StringData(3) -ne "$version.0") {
            throw 'Taille ou version incorrecte du programme dans le MSI.'
        }
        $found = $true
    }
    if (-not $found) { throw 'Programme introuvable dans le MSI.' }
    if ($segments.Count) { throw "Segments absents du MSI : $($segments.Keys -join ', ')" }
} finally {
    [void]$files.Close()
}

& (Join-Path $PSScriptRoot 'package-portable.ps1') -Version $version -VerifyOnly

foreach ($file in @($msi, $zip)) {
    $digest = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    "$digest  $($file.Name)"
}
