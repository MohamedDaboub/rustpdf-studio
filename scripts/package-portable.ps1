# Create or check the standalone Windows distribution, including split engines.
param(
    [string]$Version,
    [switch]$VerifyOnly
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (!$Version) {
    $Version = (Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
}
if ($Version -notmatch '^\d+\.\d+\.\d+(\.\d+)?$') { throw 'Version incorrecte.' }
$release = Join-Path $root 'src-tauri/target/release'
$exe = Get-Item -LiteralPath (Join-Path $release 'rustpdf-studio.exe')
$portable = Join-Path $release 'bundle/portable'
$zip = Join-Path $portable "RustPDF.Studio_${Version}_windows-x64-portable.zip"
$inputs = [ordered]@{}
$inputs[$exe.Name] = $exe
$index = Get-Content -LiteralPath (Join-Path $root 'src-tauri/resources/engines.json') -Raw | ConvertFrom-Json
$parts = @(Get-ChildItem -LiteralPath (Join-Path $root 'src-tauri/resources/engines') -Force | Sort-Object Name)
foreach ($part in $parts) {
    if ($part.PSIsContainer -or !$part.Length -or $part.Name -cnotmatch '^(ffmpeg|gs|office|latex|tinytex)-[a-f0-9]{16}\.[0-9]{3}$') {
        throw "Segment de moteur invalide : $($part.Name)"
    }
}
# The name contains the first 16 hex digits of the complete archive SHA-256.
# Hash sequentially to bound memory even for large engines.
$buffer = [byte[]]::new(1MB)
foreach ($engine in 'ffmpeg', 'gs', 'office', 'latex', 'tinytex') {
    $segments = @($parts | Where-Object { $_.Name.StartsWith("$engine-") })
    if (!$segments.Count -or $segments.Count -ne $index.$engine.sizes.Count) { throw "Moteur incomplet : $engine" }
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        foreach ($segment in $segments) {
            $stream = $segment.OpenRead()
            try {
                while (($n = $stream.Read($buffer, 0, $buffer.Length)) -gt 0) {
                    [void]$sha.TransformBlock($buffer, 0, $n, $buffer, 0)
                }
            } finally { $stream.Dispose() }
        }
        [void]$sha.TransformFinalBlock($buffer, 0, 0)
        $digest = [BitConverter]::ToString($sha.Hash).Replace('-', '').ToLowerInvariant()
        if ($digest -cne $index.$engine.sha256) { throw "Empreinte incorrecte : $engine" }
        $prefix = $digest.Substring(0, 16)
        for ($i = 0; $i -lt $segments.Count; $i++) {
            $name = "$engine-$prefix." + $i.ToString('000')
            if ($segments[$i].Name -cne $name -or $segments[$i].Length -ne $index.$engine.sizes[$i]) {
                throw "Segment attendu : $name"
            }
            $inputs["engines/$name"] = $segments[$i]
        }
    } finally { $sha.Dispose() }
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
if (!$VerifyOnly) {
    New-Item -ItemType Directory -Force -Path $portable | Out-Null
    $temporary = "$zip.$([guid]::NewGuid()).tmp"
    $archive = [IO.Compression.ZipFile]::Open($temporary, 'Create')
    try {
        foreach ($name in $inputs.Keys) {
            $level = if ($name -eq $exe.Name) { 'Optimal' } else { 'NoCompression' }
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $inputs[$name].FullName, $name, $level)
        }
    } finally { $archive.Dispose() }
    Move-Item -LiteralPath $temporary -Destination $zip -Force
}

$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    if ($archive.Entries.Count -ne $inputs.Count) { throw 'Contenu inattendu du ZIP portable.' }
    foreach ($name in $inputs.Keys) {
        $entry = $archive.GetEntry($name)
        if (!$entry -or $entry.Length -ne $inputs[$name].Length) { throw "Fichier absent ou tronque : $name" }
        if ($name -ne $exe.Name -and $entry.CompressedLength -ne $entry.Length) {
            throw "Segment recompresse : $name"
        }
        $stream = $entry.Open()
        try {
            $embedded = Get-FileHash -InputStream $stream -Algorithm SHA256
            $expected = Get-FileHash -LiteralPath $inputs[$name].FullName -Algorithm SHA256
            if ($embedded.Hash -ne $expected.Hash) { throw "Fichier portable altere : $name" }
        } finally { $stream.Dispose() }
    }
} finally { $archive.Dispose() }
if (!$VerifyOnly) { $zip }
