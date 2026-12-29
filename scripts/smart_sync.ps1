# ============================================================
# Chillveg 智能相片同步工具 (smart_sync.ps1)
# 功能：
# 1. 掃描「放入新相片資料夾」內嘅新相片
# 2. 用 64-bit 視覺指紋 (dHash) + 檔名，自動對比現有相簿同 chillveg.store 網站相片，防止重複
# 3. 自動壓縮優化成舊 iPad 最順暢嘅高清 JPG (1400px)
# 4. 自動更新 config.js、同步網站 catalog.json 並一鍵推上 GitHub Pages
# ============================================================
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoDir = Split-Path -Parent $scriptDir
$rootDir = Split-Path -Parent $repoDir
$photosDir = Join-Path $repoDir "photos"
$inboxDir = Join-Path $rootDir "放入新相片資料夾"
$doneDir = Join-Path $inboxDir "已上傳完成"
$dupDir = Join-Path $inboxDir "重複略過"
$configPath = Join-Path $repoDir "config.js"

if (-not (Test-Path $inboxDir)) { New-Item -ItemType Directory -Path $inboxDir -Force | Out-Null }

# 計算圖片 64-bit 視覺指紋 (dHash: 9x8 灰階相鄰像素比較，改檔名或縮放都認到同一張相)
function Get-ImageDHash {
    param([System.Drawing.Image]$Img)
    $bmp = New-Object System.Drawing.Bitmap(9, 8)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
    $g.DrawImage($Img, 0, 0, 9, 8)
    $g.Dispose()

    [uint64]$hash = 0
    $bit = 0
    for ($y = 0; $y -lt 8; $y++) {
        for ($x = 0; $x -lt 8; $x++) {
            $c1 = $bmp.GetPixel($x, $y)
            $c2 = $bmp.GetPixel($x + 1, $y)
            $l1 = ($c1.R * 299 + $c1.G * 587 + $c1.B * 114)
            $l2 = ($c2.R * 299 + $c2.G * 587 + $c2.B * 114)
            if ($l1 -gt $l2) {
                $hash = $hash -bor ([uint64]1 -shl $bit)
            }
            $bit++
        }
    }
    $bmp.Dispose()
    return $hash
}

function Get-HammingDistance {
    param([uint64]$A, [uint64]$B)
    [uint64]$x = $A -bxor $B
    $count = 0
    while ($x -ne 0) {
        $x = $x -band ($x - 1)
        $count++
    }
    return $count
}

function Get-FileDHash {
    param([string]$Path)
    $fs = [System.IO.File]::OpenRead($Path)
    try {
        $img = [System.Drawing.Image]::FromStream($fs)
        try {
            return Get-ImageDHash -Img $img
        } finally {
            $img.Dispose()
        }
    } finally {
        $fs.Dispose()
    }
}

function Get-UrlDHash {
    param([string]$Url)
    try {
        $wc = New-Object System.Net.WebClient
        $wc.Headers.Add("User-Agent", "Mozilla/5.0")
        $bytes = $wc.DownloadData($Url)
        $ms = New-Object System.IO.MemoryStream(, $bytes)
        try {
            $img = [System.Drawing.Image]::FromStream($ms)
            try {
                return Get-ImageDHash -Img $img
            } finally {
                $img.Dispose()
            }
        } finally {
            $ms.Dispose()
        }
    } catch {
        return $null
    }
}

Write-Host "============================================================" -ForegroundColor Green
Write-Host "  Chillveg 智能相片同步與防重複系統" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""

# 1. 先同步最新網站產品目錄 (catalog.json)
Write-Host "[1/4] 正在同步 chillveg.store 最新網店清單..." -ForegroundColor Cyan
try {
    & python (Join-Path $scriptDir "sync_catalog.py")
} catch {
    Write-Host "  (提醒：網店清單暫時未能刷新，將使用現有記錄繼續)" -ForegroundColor Yellow
}

# 2. 掃描「放入新相片資料夾」
$newFiles = Get-ChildItem -Path $inboxDir -File | Where-Object {
    $_.Extension -match '^\.(jpg|jpeg|png|bmp)$'
}

$addedEntries = @()

if ($newFiles.Count -gt 0) {
    Write-Host ""
    Write-Host "[2/4] 發現 $($newFiles.Count) 張新相片，正在建立防重複指紋庫..." -ForegroundColor Cyan

    $knownHashes = @()

    # 2a. 計算現有本機 photos/ 所有相片嘅視覺指紋
    Get-ChildItem -Path $photosDir -File | Where-Object { $_.Extension -match '^\.(jpg|jpeg|png)$' } | ForEach-Object {
        try {
            $h = Get-FileDHash -Path $_.FullName
            $knownHashes += [PSCustomObject]@{ Label = "現有相簿 ($($_.Name))"; Hash = $h }
        } catch {}
    }

    # 2b. 計算網站 catalog.json 所有相片嘅視覺指紋 (用 375x 縮圖極快下載)
    $catalogPath = Join-Path $repoDir "catalog.json"
    if (Test-Path $catalogPath) {
        try {
            $cat = Get-Content $catalogPath -Raw -Encoding UTF8 | ConvertFrom-Json
            foreach ($p in $cat.photos) {
                $thumbUrl = $p.src -replace '/800x\.', '/375x.'
                $h = Get-UrlDHash -Url $thumbUrl
                if ($null -ne $h) {
                    $knownHashes += [PSCustomObject]@{ Label = "網站款式 ($($p.caption))"; Hash = $h }
                }
            }
        } catch {}
    }

    Write-Host "  已建立 $($knownHashes.Count) 個相片視覺指紋（包含現有相簿及網站所有款式）。" -ForegroundColor Gray

    $jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
    $encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
    $encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]86)

    foreach ($f in $newFiles) {
        try {
            $newHash = Get-FileDHash -Path $f.FullName
        } catch {
            Write-Host "  [略過] 無法讀取圖片：$($f.Name)" -ForegroundColor Yellow
            continue
        }

        # 比對視覺指紋 (Hamming distance <= 6 視為同一張相)
        $dupMatch = $null
        foreach ($kh in $knownHashes) {
            $dist = Get-HammingDistance -A $newHash -B $kh.Hash
            if ($dist -le 6) {
                $dupMatch = $kh.Label
                break
            }
        }

        if ($null -ne $dupMatch) {
            Write-Host "  [重複略過] $($f.Name)  <-->  與 $dupMatch 相同！" -ForegroundColor Yellow
            if (-not (Test-Path $dupDir)) { New-Item -ItemType Directory -Path $dupDir -Force | Out-Null }
            Move-Item -Path $f.FullName -Destination (Join-Path $dupDir $f.Name) -Force
            continue
        }

        # 唔重複 -> 壓縮優化成 1400px 高清 JPG 放入 photos/
        $safeBase = [regex]::Replace([System.IO.Path]::GetFileNameWithoutExtension($f.Name), '[^A-Za-z0-9_-]', '')
        if ([string]::IsNullOrWhiteSpace($safeBase)) { $safeBase = "photo" }
        $stamp = Get-Date -Format "yyyyMMdd_HHmmss"
        $outName = "custom_${stamp}_${safeBase}.jpg"
        $outPath = Join-Path $photosDir $outName

        $fs = [System.IO.File]::OpenRead($f.FullName)
        $img = [System.Drawing.Image]::FromStream($fs)
        $maxDim = 1400
        $w = $img.Width; $h = $img.Height
        if ($w -gt $maxDim -or $h -gt $maxDim) {
            if ($w -ge $h) { $newW = $maxDim; $newH = [int]([double]$h * $maxDim / $w) }
            else { $newH = $maxDim; $newW = [int]([double]$w * $maxDim / $h) }
        } else {
            $newW = $w; $newH = $h
        }
        $bmp = New-Object System.Drawing.Bitmap($newW, $newH)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.Clear([System.Drawing.Color]::White)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.DrawImage($img, 0, 0, $newW, $newH)
        $bmp.Save($outPath, $jpegCodec, $encParams)
        $g.Dispose(); $bmp.Dispose(); $img.Dispose(); $fs.Dispose()

        $kb = [math]::Round((Get-Item $outPath).Length / 1KB)
        Write-Host "  [已加入新相] $($f.Name) -> photos/$outName ($kb KB)" -ForegroundColor Green

        # 加入指紋庫，防止同一次放入兩張相同新相
        $knownHashes += [PSCustomObject]@{ Label = "本次新相 ($($f.Name))"; Hash = $newHash }

        $captionName = [System.IO.Path]::GetFileNameWithoutExtension($f.Name).Replace("'", "")
        $addedEntries += [PSCustomObject]@{
            src = "photos/$outName"
            caption = $captionName
        }

        if (-not (Test-Path $doneDir)) { New-Item -ItemType Directory -Path $doneDir -Force | Out-Null }
        Move-Item -Path $f.FullName -Destination (Join-Path $doneDir $f.Name) -Force
    }

    # 3. 將新相寫入 config.js
    if ($addedEntries.Count -gt 0) {
        Write-Host ""
        Write-Host "[3/4] 正在自動更新 config.js（新增 $($addedEntries.Count) 張相片）..." -ForegroundColor Cyan
        $cfgText = Get-Content $configPath -Raw -Encoding UTF8
        $insertBlocks = @()
        foreach ($e in $addedEntries) {
            $insertBlocks += "    {`r`n      src: '$($e.src)',`r`n      caption: '$($e.caption)',`r`n      price: '',`r`n      subtitle: 'Chillveg 精選款式'`r`n    }"
        }
        $insertStr = ",`r`n" + ($insertBlocks -join ",`r`n")
        # 插入於 photos: [ ... ] 最後一個 } 之後
        $idx = $cfgText.LastIndexOf("}")
        $photosCloseIdx = $cfgText.LastIndexOf("]")
        if ($photosCloseIdx -gt 0) {
            $lastObjEnd = $cfgText.LastIndexOf("}", $photosCloseIdx)
            if ($lastObjEnd -gt 0) {
                $cfgText = $cfgText.Insert($lastObjEnd + 1, $insertStr)
                [System.IO.File]::WriteAllText($configPath, $cfgText, (New-Object System.Text.UTF8Encoding($false)))
                Write-Host "  config.js 更新成功！" -ForegroundColor Green
            }
        }
    }
} else {
    Write-Host "[2/4] 「放入新相片資料夾」目前沒有新相片，只同步現有改動與網店目錄。" -ForegroundColor Gray
}

# 4. 一鍵推上 GitHub Pages
Write-Host ""
Write-Host "[4/4] 正在上傳最新相簿到 GitHub Pages..." -ForegroundColor Cyan
Push-Location $repoDir
try {
    & git add -A
    $status = & git status --porcelain
    if ($status) {
        & git commit -m "Smart sync Chillveg photos and catalog"
        & git pull --no-rebase -X ours origin main
        & git push origin main
        Write-Host ""
        Write-Host "============================================================" -ForegroundColor Green
        Write-Host "  全部完成！約 1 分鐘後 iPad 重整就會播最新相片：" -ForegroundColor Green
        Write-Host "  https://heihei740.github.io/Chillveg/" -ForegroundColor White
        Write-Host "============================================================" -ForegroundColor Green
    } else {
        Write-Host "  所有相片已經係最新狀態，無需重複上傳！" -ForegroundColor Green
    }
} finally {
    Pop-Location
}
