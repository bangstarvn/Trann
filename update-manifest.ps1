# Tự động quét ảnh trong thư mục photos/ và tạo lại photos/manifest.json
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$photosDir = Join-Path $root 'photos'
$manifestPath = Join-Path $photosDir 'manifest.json'

if (-not (Test-Path $photosDir)) {
    New-Item -ItemType Directory -Path $photosDir | Out-Null
}

# Giữ lại caption cũ nếu đã chỉnh tay trước đó
$existingCaptions = @{}
if (Test-Path $manifestPath) {
    try {
        $old = Get-Content -Raw -Encoding UTF8 $manifestPath | ConvertFrom-Json
        foreach ($item in $old) {
            if ($item -is [PSCustomObject] -and $item.file -and $item.caption) {
                $existingCaptions[$item.file] = $item.caption
            }
        }
    } catch {}
}

$exts = @('.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif')
$files = Get-ChildItem -Path $photosDir -File |
    Where-Object { $exts -contains $_.Extension.ToLowerInvariant() } |
    Sort-Object Name

$entries = @()
foreach ($f in $files) {
    $cap = if ($existingCaptions.ContainsKey($f.Name)) {
        $existingCaptions[$f.Name]
    } else {
        [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    }
    $entries += [ordered]@{
        file    = $f.Name
        caption = $cap
    }
}

$json = if ($entries.Count -eq 0) {
    '[]'
} elseif ($entries.Count -eq 1) {
    "[" + ($entries[0] | ConvertTo-Json -Depth 3) + "]"
} else {
    $entries | ConvertTo-Json -Depth 3
}

[System.IO.File]::WriteAllText($manifestPath, $json, [System.Text.UTF8Encoding]::new($false))
Write-Host "Da cap nhat $($entries.Count) anh vao $manifestPath"
