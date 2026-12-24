param([string]$Source = "$env:ProgramFiles\Tesseract-OCR")
$ErrorActionPreference = 'Stop'
# Explicit x64 runtime dependency list for the 5.4.0.20240606 Windows distribution.
$files = @(
    'tesseract.exe', 'libtesseract-5.dll', 'libarchive-13.dll', 'libleptonica-6.dll',
    'libtiff-6.dll', 'libgcc_s_seh-1.dll', 'libstdc++-6.dll', 'libwinpthread-1.dll',
    'libb2-1.dll', 'libbz2-1.dll', 'libcrypto-3-x64.dll', 'libexpat-1.dll',
    'libiconv-2.dll', 'liblz4.dll', 'liblzma-5.dll', 'zlib1.dll', 'libzstd.dll',
    'libgif-7.dll', 'libjpeg-8.dll', 'libopenjp2-7.dll', 'libpng16-16.dll',
    'libwebp-7.dll', 'libwebpmux-3.dll', 'libdeflate.dll', 'libjbig-0.dll',
    'libLerc.dll', 'libsharpyuv-0.dll', 'tessdata/pdf.ttf', 'doc/LICENSE', 'doc/AUTHORS'
)
$dest = Join-Path (Split-Path -Parent $PSScriptRoot) 'src-tauri/resources'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
$path = Join-Path $dest 'ocr-win-x64.zip'
$archive = [System.IO.Compression.ZipFile]::Open($path, 'Create')
try {
    foreach ($name in $files) {
        $file = Get-Item -LiteralPath (Join-Path $Source $name)
        $entry = $archive.CreateEntry($name, [System.IO.Compression.CompressionLevel]::Optimal)
        $entry.LastWriteTime = [DateTimeOffset]'2024-06-06T00:00:00+00:00'
        $inputStream = $file.OpenRead()
        try {
            $outputStream = $entry.Open()
            try { $inputStream.CopyTo($outputStream) } finally { $outputStream.Dispose() }
        } finally { $inputStream.Dispose() }
    }
} finally { $archive.Dispose() }
Get-FileHash -LiteralPath $path
