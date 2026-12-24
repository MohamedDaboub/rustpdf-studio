# Build-time only. Pass -Source <archive.7z> to rebuild from an offline copy.
param(
    [string]$Source,
    [string]$Destination = (Join-Path $PSScriptRoot '../src-tauri/resources/ffmpeg-win-x64.zip'),
    [string]$SevenZip = '7z.exe'
)
$ErrorActionPreference = 'Stop'
$build = 'ffmpeg-9.1-full_build-shared'
$url = "https://www.gyan.dev/ffmpeg/builds/packages/$build.7z"
$expected = '6bc6f09cd4379ed914489728044c1e0115861a9d47f7a1c07d71b8bec02708d7'
$files = @(
    'bin/ffmpeg.exe', 'bin/ffprobe.exe',
    'bin/avcodec-63.dll', 'bin/avdevice-63.dll', 'bin/avfilter-12.dll',
    'bin/avformat-63.dll', 'bin/avutil-61.dll', 'bin/swresample-7.dll',
    'bin/swscale-10.dll', 'LICENSE', 'README.txt'
)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$work = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()))
try {
    if (!$Source) {
        $Source = Join-Path $work.FullName "$build.7z"
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $Source
    }
    if ((Get-FileHash -LiteralPath $Source -Algorithm SHA256).Hash -ne $expected) {
        throw "Unexpected SHA256 for $build.7z"
    }
    & $SevenZip x (Resolve-Path -LiteralPath $Source).Path "-o$($work.FullName)" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not extract FFmpeg' }

    $runtime = Join-Path $work.FullName 'ffmpeg.zip'
    $archive = [IO.Compression.ZipFile]::Open($runtime, 'Create')
    try {
        foreach ($name in $files) {
            $file = Get-Item -LiteralPath (Join-Path $work.FullName "$build/$name")
            $entry = $archive.CreateEntry($file.Name, [IO.Compression.CompressionLevel]::Optimal)
            $entry.LastWriteTime = [DateTimeOffset]'2026-01-01T00:00:00+00:00'
            $inputStream = $file.OpenRead()
            try {
                $outputStream = $entry.Open()
                try { $inputStream.CopyTo($outputStream) } finally { $outputStream.Dispose() }
            } finally { $inputStream.Dispose() }
        }
    } finally { $archive.Dispose() }

    # Validate the actual flat runtime archive with no system FFmpeg on PATH.
    $test = Join-Path $work.FullName 'test'
    [IO.Compression.ZipFile]::ExtractToDirectory($runtime, $test)
    $savedPath = $env:Path
    Push-Location -LiteralPath $test
    try {
        $env:Path = $test
        & .\ffmpeg.exe -nostdin -loglevel error -f lavfi -i testsrc2=size=128x72:rate=5 -f lavfi -i sine=frequency=440 -t 1 -c:v libx264 -pix_fmt yuv420p -c:a aac clip.mp4
        if ($LASTEXITCODE -ne 0) { throw 'FFmpeg MP4 encoding failed' }
        $probe = & .\ffprobe.exe -v error -show_entries stream=codec_name -of json clip.mp4 | ConvertFrom-Json
        if ($LASTEXITCODE -ne 0 -or $probe.streams.codec_name -notcontains 'h264' -or $probe.streams.codec_name -notcontains 'aac') {
            throw 'FFprobe did not find both H.264 and AAC'
        }
    } finally {
        $env:Path = $savedPath
        Pop-Location
    }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Destination) | Out-Null
    Copy-Item -LiteralPath $runtime -Destination $Destination
    Get-FileHash -LiteralPath $Destination -Algorithm SHA256
} finally {
    Remove-Item -LiteralPath $work.FullName -Recurse -Force
}
