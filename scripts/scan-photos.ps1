[CmdletBinding()]
param()

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

function ConvertTo-JsDoubleQuotedString {
  param(
    [AllowEmptyString()]
    [string]$Text
  )

  if ($null -eq $Text) {
    return '""'
  }

  $escaped = $Text.Replace('\', '\\').Replace('"', '\"').Replace("`r", '\r').Replace("`n", '\n').Replace("`t", '\t')
  return '"' + $escaped + '"'
}

$scriptDir = $PSScriptRoot
if ([string]::IsNullOrEmpty($scriptDir)) {
  $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
}

$photosDir = [System.IO.Path]::GetFullPath((Join-Path $scriptDir '..\assets\photos'))
$outputFile = [System.IO.Path]::GetFullPath((Join-Path $scriptDir 'generated-photos-snippet.txt'))

if (-not (Test-Path -LiteralPath $photosDir -PathType Container)) {
  Write-Host "未找到照片目录：$photosDir" -ForegroundColor Yellow
  Write-Host "请先创建 assets\photos\ 文件夹，并放入你们的合照（支持 .jpg / .jpeg / .png / .webp / .gif），然后再运行本脚本。" -ForegroundColor Cyan
  exit 0
}

$allowedExts = @('.jpg', '.jpeg', '.png', '.webp', '.gif')
$imageFiles = Get-ChildItem -LiteralPath $photosDir -File |
  Where-Object { $allowedExts -contains $_.Extension.ToLowerInvariant() } |
  Sort-Object -Property Name

if (-not $imageFiles -or $imageFiles.Count -eq 0) {
  Write-Host "------------------------------------------------------------" -ForegroundColor DarkYellow
  Write-Host "  assets\photos\ 文件夹里暂时还没有图片哦！" -ForegroundColor Yellow
  Write-Host "------------------------------------------------------------" -ForegroundColor DarkYellow
  Write-Host "请按以下步骤操作："
  Write-Host "  1. 打开文件夹：$photosDir"
  Write-Host "  2. 放入 15 ~ 35 张珍藏照片（支持 .jpg / .jpeg / .png / .webp / .gif）"
  Write-Host "     小技巧：可以用 01_初遇.jpg、02_旅行.png 这样命名，列表顺序会更整齐。"
  Write-Host "  3. 重新运行本脚本：powershell -ExecutionPolicy Bypass -File .\scripts\scan-photos.ps1"
  Write-Host "  4. 复制生成的片段粘贴进 js\memories.config.js 的 photos: [ ... ] 中即可！"
  exit 0
}

$padWidth = [Math]::Max(2, $imageFiles.Count.ToString().Length)
$entries = New-Object System.Collections.Generic.List[string]
$index = 1

foreach ($file in $imageFiles) {
  $idStr = 'p' + $index.ToString().PadLeft($padWidth, '0')
  $srcStr = 'assets/photos/' + $file.Name
  $titleStr = [System.IO.Path]::GetFileNameWithoutExtension($file.Name)
  $dateStr = $file.LastWriteTime.ToString('yyyy.MM.dd')

  $entry = @(
    "  {",
    "    id: $(ConvertTo-JsDoubleQuotedString $idStr),",
    "    src: $(ConvertTo-JsDoubleQuotedString $srcStr),",
    "    title: $(ConvertTo-JsDoubleQuotedString $titleStr),",
    "    date: $(ConvertTo-JsDoubleQuotedString $dateStr),",
    "    location: $(ConvertTo-JsDoubleQuotedString '点击补充地点'),",
    "    tag: $(ConvertTo-JsDoubleQuotedString '日常'),",
    "    story: $(ConvertTo-JsDoubleQuotedString '点击补充这张照片背后的回忆...')",
    "  }"
  ) -join "`r`n"

  $entries.Add($entry)
  $index += 1
}

$snippetBody = ($entries -join ",`r`n")
$fullSnippet = @(
  "// 共扫描到 $($imageFiles.Count) 张照片，请复制下方 photos 数组替换 js/memories.config.js 中的对应区块：",
  "photos: [",
  $snippetBody,
  "]"
) -join "`r`n"

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($outputFile, $fullSnippet + "`r`n", $utf8NoBom)

Write-Output $fullSnippet
Write-Host ""
Write-Host "已生成 $($imageFiles.Count) 条照片配置，并保存到：$outputFile" -ForegroundColor Green
Write-Host "直接打开该 txt 文件全选复制，替换 js\memories.config.js 里的 photos: [...] 即可！" -ForegroundColor Cyan
