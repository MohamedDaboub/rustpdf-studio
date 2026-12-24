# Build-time only. Use the extracted official Windows x64 distribution and
# the app-local x64 CRT from Visual Studio Build Tools. Never run an installer.
param(
    [string]$Source = "$env:USERPROFILE\scoop\apps\ghostscript\10.07.1",
    [string]$Crt,
    [string]$OutputPath = (Join-Path $PSScriptRoot '../src-tauri/resources/gs-win-x64.zip')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (!$Crt) {
    $vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
    $dll = & $vswhere -latest -products '*' -find 'VC\Redist\MSVC\14.52.37025\x64\Microsoft.VC145.CRT\vcruntime140.dll' | Select-Object -First 1
    if (!$dll) { throw 'Specify -Crt with the x64 Microsoft.VC145.CRT directory (14.52.37025).' }
    $Crt = Split-Path -Parent $dll
}
# The official DLL embeds Resource (including fonts), Init and lib in %rom%.
$hashes = @{
    'gswin64c.exe' = 'DE3BCE7C03DFCE0DFD78AF8BF1D464C6A21FBCB7237F127EC5C027179D2C2741'
    'gsdll64.dll' = 'AF9BCD9313956AEA105FD38DA35413D50E446548BA21B6E85B87DA3F24E8C546'
    'msvcp140.dll' = '59D325227321D52B9A523EA401CE6787A5D59F78229A0FF3A6F124E5D3445685'
    'vcruntime140_1.dll' = 'A14B4A42A2C6DF04D6D53A8340816023D953406F7F3D94996C7CAB30C414FF63'
    'vcruntime140.dll' = 'EB1EE979BF02324712346E5BDBFC59C785388BC50D18CC2688AAE4B0734915A0'
}
$files = @{}
foreach ($name in $hashes.Keys) {
    $path = if ($name.StartsWith('gs')) { Join-Path $Source "bin/$name" } else { Join-Path $Crt $name }
    if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $hashes[$name]) {
        throw "Unexpected binary: $path"
    }
    $files["bin/$name"] = $path
}
foreach ($name in 'doc/COPYING', 'doc/src/thirdparty.rst', 'lib/PDFA_def.ps') {
    $files[$name] = (Get-Item -LiteralPath (Join-Path $Source $name)).FullName
}
foreach ($file in Get-ChildItem (Join-Path $Source 'iccprofiles') -Filter '*.icc' -File) {
    $files["iccprofiles/$($file.Name)"] = $file.FullName
}
if (!$files['iccprofiles/srgb.icc']) { throw 'Missing sRGB profile' }
$notice = @'
GPL Ghostscript 10.07.1 (Windows x64)
Copyright (C) 2026 Artifex Software, Inc. All rights reserved.
GNU Affero General Public License v3. See doc/COPYING and doc/src/thirdparty.rst.
Unmodified binaries and selected resources from:
https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/download/gs10071/gs10071w64.exe
Source code:
https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/download/gs10071/ghostscript-10.07.1.tar.gz

Microsoft Visual C++ Redistributable 14.52.37025 (x64)
Copyright (C) Microsoft Corporation. All rights reserved.
msvcp140.dll, vcruntime140.dll, vcruntime140_1.dll are Microsoft runtime
components distributed separately under Microsoft Visual Studio license terms.
'@
$files['NOTICE.txt'] = $null
$names = [string[]]$files.Keys
[Array]::Sort($names, [StringComparer]::Ordinal)
$archive = [System.IO.Compression.ZipFile]::Open($OutputPath, 'Create')
try {
    foreach ($name in $names) {
        $entry = $archive.CreateEntry($name, [System.IO.Compression.CompressionLevel]::Optimal)
        $entry.LastWriteTime = [DateTimeOffset]'2026-05-19T00:00:00+00:00'
        $stream = $entry.Open()
        try {
            if ($name -eq 'NOTICE.txt') {
                $bytes = [Text.Encoding]::UTF8.GetBytes($notice.Replace("`r`n", "`n") + "`n")
                $stream.Write($bytes, 0, $bytes.Length)
            } else {
                $reader = [IO.File]::OpenRead($files[$name])
                try { $reader.CopyTo($stream) } finally { $reader.Dispose() }
            }
        } finally { $stream.Dispose() }
    }
} finally { $archive.Dispose() }
Get-FileHash -LiteralPath $OutputPath -Algorithm SHA256
