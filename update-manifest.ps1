# Tự động quét ảnh trong thư mục photos/, đồng bộ manifest.json và gán caption ngẫu nhiên không trùng cho ảnh chưa có caption
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$photosDir = Join-Path $root 'photos'
$manifestPath = Join-Path $photosDir 'manifest.json'

if (-not (Test-Path $photosDir)) {
    New-Item -ItemType Directory -Path $photosDir | Out-Null
}

# Bộ caption nhẹ nhàng, tinh tế (không lặp lại trong cùng một lượt)
$captionPool = @(
    'Một khoảnh khắc khiến bầu trời đêm nay sáng hơn một chút ✦',
    'Giữa hàng vạn vì sao, vẫn dễ dàng nhận ra em nhất',
    'Nụ cười này đủ làm cả dải ngân hà dịu lại',
    'Không cần tìm sao băng, vì điều ước đẹp nhất đang ở ngay đây',
    'Ánh nắng nào rơi lại trên khung hình này thế',
    'Một hành tinh nhỏ nhưng mang theo rất nhiều bình yên',
    'Có những khoảnh khắc chỉ cần nhìn lại là thấy ngày vui hẳn lên',
    'Giữ lại một chút dịu dàng của em ở góc trời này',
    'Vũ trụ rộng lớn, nhưng quỹ đạo nào cũng xoay quanh em',
    'Chẳng hiểu sao cứ lướt tới tấm này là đứng lại hơi lâu',
    'Một chấm sáng rất riêng giữa bầu trời đêm',
    'Bình yên đôi khi chỉ đơn giản là nhìn thấy em cười',
    'Mỗi lần nhìn lại vẫn thấy rung động như lần đầu',
    'Nét dịu dàng không lẫn vào đâu được',
    'Trời có nhiều sao đến mấy cũng chẳng bằng ánh mắt em',
    'Một ngày nắng đẹp, và em còn rực rỡ hơn cả nắng',
    'Cất riêng khoảnh khắc này vào một quỹ đạo thật đẹp',
    'Dải ngân hà này đẹp hơn hẳn từ khi có em xuất hiện',
    'Nhẹ nhàng, trong trẻo và đáng nhớ theo một cách rất riêng',
    'Có một vì sao nhỏ vừa vô tình đi lạc vào tim anh',
    'Khung hình này xứng đáng có một hành tinh riêng',
    'Nhìn em ở góc này thấy mọi muộn phiền tự dưng nhỏ xíu lại',
    'Một chút ngọt ngào gửi lại giữa không gian bao la',
    'Chỉ mong em lúc nào cũng giữ được nét tươi tắn này',
    'Đẹp theo kiểu càng ngắm lâu càng thấy thích',
    'Lại thêm một lý do để tin rằng những điều đẹp đẽ là có thật',
    'Gió nhẹ, trời trong, và em ở ngay giữa khung hình',
    'Nếu gom hết những khoảnh khắc đẹp của em, chắc cần cả một thiên hà',
    'Đôi khi một bức ảnh thôi cũng đủ làm cả buổi tối trở nên ấm áp',
    'Không phô trương, chỉ lặng lẽ tỏa sáng theo cách của riêng em',
    'Giữ một vé đi qua hành tinh này thêm nhiều lần nữa nhé',
    'Nét cười này thực sự có sức hút hơn cả lực hấp dẫn',
    'Một mảnh ký ức trong veo giữa bầu trời đầy sao',
    'Tấm này không cần nhiều lời, chỉ cần ngắm thôi là đủ',
    'Chúc chủ nhân của hành tinh này luôn an nhiên và hạnh phúc',
    'Khoảnh khắc nhỏ xíu nhưng đủ làm sáng cả một góc trời',
    'Em cứ rực rỡ như thế, việc lưu giữ cứ để dải ngân hà lo',
    'Dịu mắt, dịu lòng, dịu cả những ngày mệt mỏi',
    'Mỗi lần xoay vòng lại gặp nụ cười này, thấy vui thật sự',
    'Vừa đủ gần để ngắm, vừa đủ sáng để không thể rời mắt',
    'Một trong những hành tinh sáng nhất ở đây',
    'Thật may vì đã kịp giữ lại khoảnh khắc này của em',
    'Không khí quanh hành tinh này hình như toàn sự dễ thương',
    'Cả bầu trời sao cũng phải nhường ánh sáng cho khung hình này',
    'Nhìn một lần là nhớ, nhìn thêm lần nữa là thương',
    'Chút nắng ấm còn vương lại giữa ngân hà đêm',
    'Đơn giản, tự nhiên nhưng lại cuốn hút lạ kỳ',
    'Hành tinh này có tọa độ nằm thẳng trong tâm trí anh ✦'
)

function Test-IsRawFilename([string]$text, [string]$baseName) {
    if ([string]::IsNullOrWhiteSpace($text)) { return $true }
    if ($text -eq $baseName) { return $true }
    if ($text -match '^\d[\d_\-\s]+(?:n)?$') { return $true }
    if ($text -match '^(photo|img|image|dsc|pxl|screenshot|zalo|fb_img)[_\-\s]*\d') { return $true }
    return $false
}

# Giữ lại caption đã tự viết tay (bỏ qua các caption vẫn đang là tên file thô)
$existingCaptions = @{}
if (Test-Path $manifestPath) {
    try {
        $old = Get-Content -Raw -Encoding UTF8 $manifestPath | ConvertFrom-Json
        foreach ($item in $old) {
            if ($item -is [PSCustomObject] -and $item.file -and $item.caption) {
                $base = [System.IO.Path]::GetFileNameWithoutExtension($item.file)
                if (-not (Test-IsRawFilename $item.caption $base)) {
                    $existingCaptions[$item.file] = $item.caption
                }
            }
        }
    } catch {}
}

$exts = @('.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif')
$files = Get-ChildItem -Path $photosDir -File |
    Where-Object { $exts -contains $_.Extension.ToLowerInvariant() } |
    Sort-Object Name

# Trộn ngẫu nhiên danh sách caption (ưu tiên chưa dùng)
$usedSet = [System.Collections.Generic.HashSet[string]]::new()
foreach ($v in $existingCaptions.Values) { [void]$usedSet.Add($v) }

$available = $captionPool | Where-Object { -not $usedSet.Contains($_) } | Get-Random -Count $captionPool.Count
$poolIdx = 0

$entries = @()
foreach ($f in $files) {
    if ($existingCaptions.ContainsKey($f.Name)) {
        $cap = $existingCaptions[$f.Name]
    } else {
        if ($poolIdx -ge $available.Count) {
            $available = $captionPool | Get-Random -Count $captionPool.Count
            $poolIdx = 0
        }
        $cap = $available[$poolIdx]
        $poolIdx++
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
Write-Host "Da cap nhat $($entries.Count) anh kem caption ngau nhien vao $manifestPath"
