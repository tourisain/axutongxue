$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

# Source: high-res PNG to downscale
$src = 'd:\axu\favicon-512.png'
$out = 'd:\axu\favicon.ico'
$backup = 'd:\axu\favicon.ico.bak'

# Backup original
if (Test-Path $out) {
    Copy-Item $out $backup -Force
    Write-Host "Backed up original favicon.ico to $backup ($((Get-Item $out).Length) bytes)"
}

# Load source image
$srcImg = [System.Drawing.Image]::FromFile($src)
Write-Host "Source: $src ($($srcImg.Width)x$($srcImg.Height))"

# Target sizes for ICO (Bing prefers 16x16 and 32x32)
# Modern ICO supports embedded PNG data which keeps size small
$sizes = @(16, 32)

# Build ICO file structure
$ms = New-Object System.IO.MemoryStream

# === ICO Header (6 bytes) ===
$writer = New-Object System.IO.BinaryWriter $ms
$writer.Write([uint16]0)           # reserved
$writer.Write([uint16]1)           # type = 1 (icon)
$writer.Write([uint16]$sizes.Count) # image count

# === Prepare PNG data for each size ===
$pngDataList = @()
foreach ($size in $sizes) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($srcImg, 0, 0, $size, $size)
    $g.Dispose()

    $pngMs = New-Object System.IO.MemoryStream
    $bmp.Save($pngMs, [System.Drawing.Imaging.ImageFormat]::Png)
    $pngData = $pngMs.ToArray()
    $pngMs.Dispose()
    $bmp.Dispose()
    $pngDataList += , $pngData
    Write-Host "Generated ${size}x${size} PNG: $($pngData.Length) bytes"
}

# === Directory entries (16 bytes each) ===
# Data offset starts after header(6) + dir entries(16 * count)
$dataOffset = 6 + (16 * $sizes.Count)
for ($i = 0; $i -lt $sizes.Count; $i++) {
    $s = $sizes[$i]
    $pngData = $pngDataList[$i]
    $writer.Write([byte]$(if ($s -eq 256) { 0 } else { $s }))  # width (0=256)
    $writer.Write([byte]$(if ($s -eq 256) { 0 } else { $s }))  # height (0=256)
    $writer.Write([byte]0)        # color palette
    $writer.Write([byte]0)        # reserved
    $writer.Write([uint16]1)      # color planes
    $writer.Write([uint16]32)     # bits per pixel
    $writer.Write([uint32]$pngData.Length)  # image data size
    $writer.Write([uint32]$dataOffset)      # offset to image data
    $dataOffset += $pngData.Length
}

# === Image data (PNG bytes) ===
foreach ($pngData in $pngDataList) {
    $writer.Write($pngData)
}

$writer.Flush()
$icoBytes = $ms.ToArray()
$ms.Dispose()
$srcImg.Dispose()

# Write ICO file
[System.IO.File]::WriteAllBytes($out, $icoBytes)
$finalSize = (Get-Item $out).Length
Write-Host ""
Write-Host "=== Result ==="
Write-Host "Generated: $out"
Write-Host "Size: $finalSize bytes"
if ($finalSize -lt 10240) {
    Write-Host "OK: Within Bing's 10KB recommendation"
} else {
    Write-Host "WARNING: Still exceeds 10KB"
}

# Verify magic bytes
$check = [System.IO.File]::ReadAllBytes($out)[0..5]
$hex = ($check | ForEach-Object { $_.ToString('X2') }) -join ' '
Write-Host "Magic bytes: $hex"
if ($hex.StartsWith('00 00 01 00')) { Write-Host "Format: VALID ICO" }
