# Native Windows Always-On-Top Pure-Vector Floating Pin Window (WPF Topmost).
# Features:
# - Pure vector semantic block layout (zero half-cut characters, zero screenshot flash).
# - Focus (highlighted sharp + surrounding softly blurred) <-> Original (100% sharp vector) toggle.
# - Scroll wheel TRUE vector zoom (LayoutTransform ScaleTransform, 60%-240%, no opacity change).
# - Hover-only top-right toolbar; right-click ContextMenu with ONLY "Copy Image" (no Reload).
# - Copy Image renders 2x DPI RenderTargetBitmap directly to Windows Clipboard (hiding toolbar cleanly).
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
$baseW = [Math]::Max(300, [Math]::Min(640, [double]$p.width))
$hasComment = -not [string]::IsNullOrWhiteSpace($p.comment)
$hasContext = [bool]$p.hasContext

$win = New-Object System.Windows.Window
$win.WindowStyle = 'None'
$win.AllowsTransparency = $true
$win.Background = [System.Windows.Media.Brushes]::Transparent
$win.Topmost = $true
$win.ShowInTaskbar = $false
$win.ResizeMode = 'NoResize'
$win.SizeToContent = 'WidthAndHeight'
$win.WindowStartupLocation = 'CenterScreen'

$conv = New-Object System.Windows.Media.BrushConverter
$bgBrush = $conv.ConvertFromString($(if ($isDark) { '#151821' } else { '#FFFFFF' }))
$borderBrush = $conv.ConvertFromString($(if ($isDark) { '#26FFFFFF' } else { '#220F172A' }))
$textBrush = $conv.ConvertFromString($(if ($isDark) { '#F3F4F6' } else { '#18181B' }))
$mutedBrush = $conv.ConvertFromString($(if ($isDark) { '#9CA3AF' } else { '#64748B' }))
$codeBrush = $conv.ConvertFromString($(if ($isDark) { '#18FFFFFF' } else { '#100F172A' }))
$preBrush = $conv.ConvertFromString($(if ($isDark) { '#1C202C' } else { '#F6F8FB' }))
$strokeBrush = $conv.ConvertFromString($(if ($p.strokeColor) { $p.strokeColor } else { '#D98A16' }))
$fillBrush = $conv.ConvertFromString($(if ($isDark) { '#36F6C248' } else { '#33F5B226' }))

$scaleTransform = New-Object System.Windows.Media.ScaleTransform(1.0, 1.0)
$blurEffect = New-Object System.Windows.Media.Effects.BlurEffect
$blurEffect.Radius = 5.5

$outer = New-Object System.Windows.Controls.Border
$outer.Margin = '12'
$outer.Width = $baseW
$outer.CornerRadius = '14'
$outer.BorderThickness = '1.5'
$outer.BorderBrush = $borderBrush
$outer.Background = $bgBrush
$outer.LayoutTransform = $scaleTransform
$shadow = New-Object System.Windows.Media.Effects.DropShadowEffect
$shadow.BlurRadius = 18
$shadow.ShadowDepth = 4
$shadow.Opacity = 0.25
$outer.Effect = $shadow

$rootGrid = New-Object System.Windows.Controls.Grid
$stack = New-Object System.Windows.Controls.StackPanel
$stack.Orientation = 'Vertical'

# Accent bar
$accent = New-Object System.Windows.Shapes.Rectangle
$accent.Height = 2.5
$accent.Fill = $strokeBrush
$stack.Children.Add($accent) | Out-Null

$contentPanel = New-Object System.Windows.Controls.StackPanel
$contentPanel.Margin = '20,16,20,16'

$ctxElements = New-Object System.Collections.ArrayList
$hitBorders = New-Object System.Collections.ArrayList

foreach ($blk in $p.blocks) {
  $tb = New-Object System.Windows.Controls.TextBlock
  $tb.TextWrapping = 'Wrap'
  $tb.FontSize = $(if ($blk.tag -eq 'h') { 15.5 } elseif ($blk.tag -eq 'pre') { 12.5 } else { 14 })
  $tb.LineHeight = $(if ($blk.tag -eq 'pre') { 20 } else { 25 })
  $tb.Foreground = $textBrush
  $tb.Margin = '0,0,0,6'
  if ($blk.tag -eq 'h') { $tb.FontWeight = 'Bold' }
  if ($blk.tag -eq 'pre') { $tb.FontFamily = New-Object System.Windows.Media.FontFamily('Consolas, Menlo, monospace') }

  if ($blk.tag -eq 'li') {
    $bul = New-Object System.Windows.Controls.TextBlock
    $bul.Text = '• '
    $bul.Foreground = $mutedBrush
    $bul.Effect = $(if ($hasContext) { $blurEffect } else { $null })
    $bul.Opacity = $(if ($hasContext) { 0.45 } else { 1.0 })
    $null = $ctxElements.Add($bul)
    $tb.Inlines.Add((New-Object System.Windows.Documents.InlineUIContainer($bul))) | Out-Null
  }

  foreach ($run in $blk.runs) {
    if ($run.hit) {
      $rTb = New-Object System.Windows.Controls.TextBlock
      $rTb.Text = [string]$run.text
      $rTb.TextWrapping = 'Wrap'
      $rTb.Foreground = $textBrush
      if ($run.bold) { $rTb.FontWeight = 'Bold' }
      if ($run.italic) { $rTb.FontStyle = 'Italic' }
      if ($run.code) { $rTb.FontFamily = New-Object System.Windows.Media.FontFamily('Consolas, monospace') }
      $bdr = New-Object System.Windows.Controls.Border
      $bdr.Background = $fillBrush
      $bdr.BorderBrush = $strokeBrush
      $bdr.BorderThickness = '1'
      $bdr.CornerRadius = '4'
      $bdr.Padding = '3,0,3,0'
      $bdr.Child = $rTb
      $null = $hitBorders.Add($bdr)
      $tb.Inlines.Add((New-Object System.Windows.Documents.InlineUIContainer($bdr))) | Out-Null
    } else {
      $cTb = New-Object System.Windows.Controls.TextBlock
      $cTb.Text = [string]$run.text
      $cTb.TextWrapping = 'Wrap'
      $cTb.Foreground = $textBrush
      if ($run.bold) { $cTb.FontWeight = 'Bold' }
      if ($run.italic) { $cTb.FontStyle = 'Italic' }
      if ($run.code) { $cTb.FontFamily = New-Object System.Windows.Media.FontFamily('Consolas, monospace'); $cTb.Background = $codeBrush }
      if ($hasContext) {
        $cTb.Effect = $blurEffect
        $cTb.Opacity = 0.45
      }
      $null = $ctxElements.Add($cTb)
      $tb.Inlines.Add((New-Object System.Windows.Documents.InlineUIContainer($cTb))) | Out-Null
    }
  }

  if ($blk.tag -eq 'pre') {
    $preWrap = New-Object System.Windows.Controls.Border
    $preWrap.Background = $preBrush
    $preWrap.BorderBrush = $borderBrush
    $preWrap.BorderThickness = '1'
    $preWrap.CornerRadius = '8'
    $preWrap.Padding = '10,8,10,8'
    $preWrap.Margin = '0,2,0,6'
    $preWrap.Child = $tb
    $contentPanel.Children.Add($preWrap) | Out-Null
  } else {
    $contentPanel.Children.Add($tb) | Out-Null
  }
}

$stack.Children.Add($contentPanel) | Out-Null

if ($hasComment) {
  $cmtBorder = New-Object System.Windows.Controls.Border
  $cmtBorder.Padding = '20,8,20,10'
  $cmtBorder.BorderThickness = '0,1,0,0'
  $cmtBorder.BorderBrush = $borderBrush
  $cmtTb = New-Object System.Windows.Controls.TextBlock
  $cmtTb.Text = [string]$p.comment
  $cmtTb.TextWrapping = 'Wrap'
  $cmtTb.Foreground = $textBrush
  $cmtTb.FontSize = 12.5
  $cmtBorder.Child = $cmtTb
  $stack.Children.Add($cmtBorder) | Out-Null
}

$rootGrid.Children.Add($stack) | Out-Null

# Hover-only top-right toolbar
$bar = New-Object System.Windows.Controls.Border
$bar.HorizontalAlignment = 'Right'
$bar.VerticalAlignment = 'Top'
$bar.Margin = '0,8,8,0'
$bar.CornerRadius = '12'
$bar.BorderThickness = '1'
$bar.BorderBrush = $borderBrush
$bar.Background = $bgBrush
$bar.Padding = '4,2,4,2'
$bar.Visibility = 'Collapsed'

$barPanel = New-Object System.Windows.Controls.StackPanel
$barPanel.Orientation = 'Horizontal'

function Make-Btn([string]$label) {
  $b = New-Object System.Windows.Controls.Button
  $b.Content = $label
  $b.Height = 22
  $b.Padding = '7,0,7,0'
  $b.Margin = '2,0,2,0'
  $b.FontSize = 11
  $b.Background = [System.Windows.Media.Brushes]::Transparent
  $b.Foreground = $textBrush
  $b.BorderThickness = '0'
  $b.Cursor = 'Hand'
  return $b
}

$lblFocus = $(if ($isEn) { 'Focus' } else { '聚焦' })
$lblClear = $(if ($isEn) { 'Original' } else { '原图' })
$lblCopy = $(if ($isEn) { 'Copy' } else { '复制' })
$lblCopied = $(if ($isEn) { 'Copied' } else { '已复制' })
$lblCopyImg = $(if ($isEn) { 'Copy Image' } else { '复制图片' })

if ($hasContext) {
  $btnFocus = Make-Btn $lblFocus
  $btnClear = Make-Btn $lblClear
  $btnFocus.FontWeight = 'Bold'
  $btnFocus.Add_Click({
    foreach ($el in $ctxElements) { $el.Effect = $blurEffect; $el.Opacity = 0.45 }
    foreach ($hb in $hitBorders) { $hb.BorderThickness = '1' }
    $btnFocus.FontWeight = 'Bold'
    $btnClear.FontWeight = 'Normal'
  })
  $btnClear.Add_Click({
    foreach ($el in $ctxElements) { $el.Effect = $null; $el.Opacity = 1.0 }
    foreach ($hb in $hitBorders) { $hb.BorderThickness = '0' }
    $btnFocus.FontWeight = 'Normal'
    $btnClear.FontWeight = 'Bold'
  })
  $barPanel.Children.Add($btnFocus) | Out-Null
  $barPanel.Children.Add($btnClear) | Out-Null
}

$copyImageBlock = {
  $prevVis = $bar.Visibility
  $bar.Visibility = 'Collapsed'
  $rootGrid.UpdateLayout()
  $wPx = [Math]::Max(1, [int][Math]::Ceiling($outer.ActualWidth * 2))
  $hPx = [Math]::Max(1, [int][Math]::Ceiling($outer.ActualHeight * 2))
  $rtb = New-Object System.Windows.Media.Imaging.RenderTargetBitmap($wPx, $hPx, 192, 192, [System.Windows.Media.PixelFormats]::Pbgra32)
  $rtb.Render($outer)
  try { [System.Windows.Clipboard]::SetImage($rtb) } catch {}
  $bar.Visibility = $prevVis
  $btnCopy.Content = $lblCopied
}

$btnCopy = Make-Btn $lblCopy
$btnCopy.Add_Click($copyImageBlock)
$barPanel.Children.Add($btnCopy) | Out-Null

$btnClose = Make-Btn '×'
$btnClose.Add_Click({ $win.Close() })
$barPanel.Children.Add($btnClose) | Out-Null

$bar.Child = $barPanel
$rootGrid.Children.Add($bar) | Out-Null

# Clean right-click menu: ONLY Copy Image (zero Reload)
$ctxMenu = New-Object System.Windows.Controls.ContextMenu
$miCopy = New-Object System.Windows.Controls.MenuItem
$miCopy.Header = $lblCopyImg
$miCopy.Add_Click($copyImageBlock)
$ctxMenu.Items.Add($miCopy) | Out-Null
$outer.ContextMenu = $ctxMenu

$outer.Child = $rootGrid
$win.Content = $outer

$win.Add_MouseEnter({ $bar.Visibility = 'Visible'; $btnCopy.Content = $lblCopy })
$win.Add_MouseLeave({ $bar.Visibility = 'Collapsed' })
$win.Add_MouseLeftButtonDown({
  try { $win.DragMove() } catch {}
})
$win.Add_KeyDown({
  param($s, $e)
  if ($e.Key -eq 'Escape') { $win.Close() }
})

# Scroll wheel -> LIQUID-SMOOTH TRUE VECTOR ZOOM (60% - 240%, eased WPF DoubleAnimation!)
$script:zoom = 1.0
$zoomEase = New-Object System.Windows.Media.Animation.CubicEase
$zoomEase.EasingMode = [System.Windows.Media.Animation.EasingMode]::EaseOut
$win.Add_PreviewMouseWheel({
  param($s, $e)
  $step = [Math]::Max(-0.075, [Math]::Min(0.075, ($e.Delta / 120.0) * 0.068))
  $script:zoom = [Math]::Max(0.6, [Math]::Min(2.4, [Math]::Round($script:zoom * [Math]::Exp($step), 3)))
  $animX = New-Object System.Windows.Media.Animation.DoubleAnimation($script:zoom, [System.Windows.Duration]([TimeSpan]::FromMilliseconds(140)))
  $animX.EasingFunction = $zoomEase
  $animY = New-Object System.Windows.Media.Animation.DoubleAnimation($script:zoom, [System.Windows.Duration]([TimeSpan]::FromMilliseconds(140)))
  $animY.EasingFunction = $zoomEase
  $scaleTransform.BeginAnimation([System.Windows.Media.ScaleTransform]::ScaleXProperty, $animX)
  $scaleTransform.BeginAnimation([System.Windows.Media.ScaleTransform]::ScaleYProperty, $animY)
  $e.Handled = $true
})

# Parent daemon liveness watchdog so orphaned pins never linger after Antigravity or daemon exits
$parentPid = 0
if ($p.PSObject.Properties.Name -contains 'parentPid') {
  [void][int]::TryParse([string]$p.parentPid, [ref]$parentPid)
}
if ($parentPid -gt 1) {
  $hb = New-Object System.Windows.Threading.DispatcherTimer
  $hb.Interval = [TimeSpan]::FromSeconds(8)
  $hb.Add_Tick({
    try {
      $proc = Get-Process -Id $parentPid -ErrorAction Stop
      if ($proc.HasExited) { $hb.Stop(); $win.Close() }
    } catch {
      $hb.Stop()
      $win.Close()
    }
  })
  $hb.Start()
  $win.Add_Closed({ try { $hb.Stop() } catch {} })
}

$null = $win.ShowDialog()
