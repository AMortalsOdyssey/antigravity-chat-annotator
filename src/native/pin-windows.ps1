# Native Windows Always-On-Top Frameless Floating Pin Window (WPF Topmost + BlurEffect + Sharp Focus Cutout).
# Launched via built-in PowerShell (zero external dependencies, zero taskbar clutter).
param([string]$PayloadPath)
if (-not $PayloadPath -or -not (Test-Path -LiteralPath $PayloadPath)) { exit 0 }

$raw = Get-Content -LiteralPath $PayloadPath -Raw -Encoding UTF8
try { Remove-Item -LiteralPath $PayloadPath -Force -ErrorAction SilentlyContinue } catch {}
if (-not $raw) { exit 0 }
$p = $raw | ConvertFrom-Json

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

$isDark = ($p.theme -eq 'dark')
$isEn = ($p.lang -eq 'en')
$w = [Math]::Max(220, [Math]::Min(680, [double]$p.width))
$h = [Math]::Max(72, [Math]::Min(460, [double]$p.height))
$hasComment = -not [string]::IsNullOrWhiteSpace($p.comment)
$winH = [Math]::Min(540, $h + $(if ($hasComment) { 54 } else { 0 }))

$win = New-Object System.Windows.Window
$win.WindowStyle = 'None'
$win.AllowsTransparency = $true
$win.Background = [System.Windows.Media.Brushes]::Transparent
$win.Topmost = $true
$win.ShowInTaskbar = $false
$win.ResizeMode = 'NoResize'
$win.Width = $w + 20
$win.Height = $winH + 20
$win.WindowStartupLocation = 'CenterScreen'

$brushConv = New-Object System.Windows.Media.BrushConverter
$bgBrush = $brushConv.ConvertFromString($(if ($isDark) { '#151821' } else { '#FFFFFF' }))
$borderBrush = $brushConv.ConvertFromString($(if ($isDark) { '#33FFFFFF' } else { '#260F172A' }))
$textBrush = $brushConv.ConvertFromString($(if ($isDark) { '#F3F4F6' } else { '#18181B' }))
$strokeBrush = $brushConv.ConvertFromString($(if ($p.strokeColor) { $p.strokeColor } else { '#D98A16' }))
$frostBrush = $brushConv.ConvertFromString($(if ($isDark) { '#700E1016' } else { '#75FFFFFF' }))

$outer = New-Object System.Windows.Controls.Border
$outer.Margin = '10'
$outer.CornerRadius = '14'
$outer.BorderThickness = '1.5'
$outer.BorderBrush = $borderBrush
$outer.Background = $bgBrush
$shadow = New-Object System.Windows.Media.Effects.DropShadowEffect
$shadow.BlurRadius = 18
$shadow.ShadowDepth = 4
$shadow.Opacity = 0.28
$outer.Effect = $shadow

$rootGrid = New-Object System.Windows.Controls.Grid
$rowMain = New-Object System.Windows.Controls.RowDefinition
$rowMain.Height = New-Object System.Windows.GridLength(1, [System.Windows.GridUnitType]::Star)
$rootGrid.RowDefinitions.Add($rowMain)
if ($hasComment) {
  $rowCmt = New-Object System.Windows.Controls.RowDefinition
  $rowCmt.Height = [System.Windows.GridLength]::Auto
  $rootGrid.RowDefinitions.Add($rowCmt)
}

$stage = New-Object System.Windows.Controls.Grid
$stage.ClipToBounds = $true
$clipGeom = New-Object System.Windows.Media.RectangleGeometry
$clipGeom.Rect = New-Object System.Windows.Rect(0, 0, $w, $h)
$clipGeom.RadiusX = 12
$clipGeom.RadiusY = 12
$stage.Clip = $clipGeom

$blurEffect = New-Object System.Windows.Media.Effects.BlurEffect
$blurEffect.Radius = 7

$bgImg = $null
$frostRect = $null
$fgImg = $null
$framesCanvas = $null

if ($p.pngBase64) {
  $bytes = [Convert]::FromBase64String($p.pngBase64)
  $ms = New-Object System.IO.MemoryStream(,$bytes)
  $bmp = New-Object System.Windows.Media.Imaging.BitmapImage
  $bmp.BeginInit()
  $bmp.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
  $bmp.StreamSource = $ms
  $bmp.EndInit()
  $bmp.Freeze()
  $ms.Dispose()

  $bgImg = New-Object System.Windows.Controls.Image
  $bgImg.Source = $bmp
  $bgImg.Stretch = 'Fill'
  $bgImg.Opacity = 0.68
  $bgImg.Effect = $blurEffect
  $stage.Children.Add($bgImg) | Out-Null

  $frostRect = New-Object System.Windows.Shapes.Rectangle
  $frostRect.Fill = $frostBrush
  $stage.Children.Add($frostRect) | Out-Null

  if ($p.focusRects -and $p.focusRects.Count -gt 0) {
    $group = New-Object System.Windows.Media.GeometryGroup
    $framesCanvas = New-Object System.Windows.Controls.Canvas
    foreach ($fr in $p.focusRects) {
      $rx = [Math]::Max(0, [double]$fr.x - 5)
      $ry = [Math]::Max(0, [double]$fr.y - 3)
      $rw = [Math]::Min($w - $rx, [double]$fr.width + 10)
      $rh = [Math]::Min($h - $ry, [double]$fr.height + 6)
      $rg = New-Object System.Windows.Media.RectangleGeometry
      $rg.Rect = New-Object System.Windows.Rect($rx, $ry, $rw, $rh)
      $rg.RadiusX = 5
      $rg.RadiusY = 5
      $group.Children.Add($rg)

      $box = New-Object System.Windows.Controls.Border
      $box.Width = $rw
      $box.Height = $rh
      $box.CornerRadius = '5'
      $box.BorderThickness = '1.25'
      $box.BorderBrush = $strokeBrush
      [System.Windows.Controls.Canvas]::SetLeft($box, $rx)
      [System.Windows.Controls.Canvas]::SetTop($box, $ry)
      $framesCanvas.Children.Add($box) | Out-Null
    }
    $fgImg = New-Object System.Windows.Controls.Image
    $fgImg.Source = $bmp
    $fgImg.Stretch = 'Fill'
    $fgImg.Clip = $group
    $stage.Children.Add($fgImg) | Out-Null
    $stage.Children.Add($framesCanvas) | Out-Null
  }
}

$textBox = New-Object System.Windows.Controls.TextBox
$textBox.Text = [string]$p.text
$textBox.IsReadOnly = $true
$textBox.TextWrapping = 'Wrap'
$textBox.BorderThickness = '0'
$textBox.Background = $bgBrush
$textBox.Foreground = $textBrush
$textBox.Padding = '16,18,16,14'
$textBox.FontSize = 13
$textBox.Visibility = $(if ($p.pngBase64) { 'Collapsed' } else { 'Visible' })
$stage.Children.Add($textBox) | Out-Null

# Top-right floating action bar
$bar = New-Object System.Windows.Controls.StackPanel
$bar.Orientation = 'Horizontal'
$bar.HorizontalAlignment = 'Right'
$bar.VerticalAlignment = 'Top'
$bar.Margin = '0,8,8,0'

function Make-MiniBtn([string]$label) {
  $b = New-Object System.Windows.Controls.Button
  $b.Content = $label
  $b.Height = 24
  $b.Padding = '8,0,8,0'
  $b.Margin = '3,0,0,0'
  $b.FontSize = 11
  $b.Background = $bgBrush
  $b.Foreground = $textBrush
  $b.BorderBrush = $borderBrush
  $b.Cursor = 'Hand'
  return $b
}

$script:mode = $(if ($p.pngBase64) { 'focus' } else { 'text' })
$lblFocus = $(if ($isEn) { 'Focus' } else { '聚焦' })
$lblClear = $(if ($isEn) { 'Clear' } else { '原图' })
$lblText = $(if ($isEn) { 'Text' } else { '文本' })

if ($p.pngBase64) {
  $btnMode = Make-MiniBtn $lblFocus
  $btnMode.Add_Click({
    if ($script:mode -eq 'focus') {
      $script:mode = 'clear'
      $btnMode.Content = $lblClear
      $bgImg.Effect = $null
      $bgImg.Opacity = 1.0
      $frostRect.Visibility = 'Collapsed'
      $textBox.Visibility = 'Collapsed'
    } elseif ($script:mode -eq 'clear') {
      $script:mode = 'text'
      $btnMode.Content = $lblText
      $textBox.Visibility = 'Visible'
    } else {
      $script:mode = 'focus'
      $btnMode.Content = $lblFocus
      $bgImg.Effect = $blurEffect
      $bgImg.Opacity = 0.68
      $frostRect.Visibility = 'Visible'
      $textBox.Visibility = 'Collapsed'
    }
  })
  $bar.Children.Add($btnMode) | Out-Null
}

$btnCopy = Make-MiniBtn $(if ($isEn) { 'Copy' } else { '复制' })
$btnCopy.Add_Click({
  try { Set-Clipboard -Value ([string]$p.text) } catch {}
})
$bar.Children.Add($btnCopy) | Out-Null

$btnClose = Make-MiniBtn '×'
$btnClose.Add_Click({ $win.Close() })
$bar.Children.Add($btnClose) | Out-Null

$stage.Children.Add($bar) | Out-Null
[System.Windows.Controls.Grid]::SetRow($stage, 0)
$rootGrid.Children.Add($stage) | Out-Null

if ($hasComment) {
  $cmtBorder = New-Object System.Windows.Controls.Border
  $cmtBorder.Padding = '12,7,12,7'
  $cmtBorder.BorderThickness = '0,1,0,0'
  $cmtBorder.BorderBrush = $borderBrush
  $cmtTb = New-Object System.Windows.Controls.TextBlock
  $cmtTb.Text = [string]$p.comment
  $cmtTb.TextWrapping = 'Wrap'
  $cmtTb.Foreground = $textBrush
  $cmtTb.FontSize = 12
  $cmtBorder.Child = $cmtTb
  [System.Windows.Controls.Grid]::SetRow($cmtBorder, 1)
  $rootGrid.Children.Add($cmtBorder) | Out-Null
}

$outer.Child = $rootGrid
$win.Content = $outer

$win.Add_MouseLeftButtonDown({
  if ($script:mode -ne 'text') {
    try { $win.DragMove() } catch {}
  }
})
$win.Add_KeyDown({
  param($s, $e)
  if ($e.Key -eq 'Escape') { $win.Close() }
})
$win.Add_PreviewMouseWheel({
  param($s, $e)
  if ($script:mode -eq 'text') { return }
  $delta = $(if ($e.Delta -gt 0) { 0.06 } else { -0.06 })
  $win.Opacity = [Math]::Max(0.45, [Math]::Min(1.0, $win.Opacity + $delta))
})

$null = $win.ShowDialog()
