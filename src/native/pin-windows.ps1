# Native Windows Always-On-Top Pure-Vector Floating Pin Window (WPF Topmost).
# Pure ASCII source (zero UTF-8/CP936 BOM or codepage corruption on Chinese Windows PowerShell 5.1).
# Features:
# - Explicit double-reveal defeats STARTF_USESHOWWINDOW=SW_HIDE when spawned detached with windowsHide.
# - Pure vector semantic block layout with multi-line Run wrapping and ScrollViewer overflow protection.
# - 8-color Light/Dark dual-token palette (fillColorArgb + hitTextColor + strokeColor).
# - Focus <-> Original toggle, smooth CubicEase vector zoom (60%-240%), hover-only toolbar,
#   right-click Copy Image only (2x DPI RenderTargetBitmap), Esc close, and 8s parent PID watchdog.
param([string]$PayloadPath)
if (-not $PayloadPath -or -not (Test-Path -LiteralPath $PayloadPath)) { exit 0 }

$errorLogPath = ''
$traceEnabled = $false
$hb = $null
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Write-PinError([string]$msg) {
  $ts = [DateTime]::UtcNow.ToString('o')
  $line = "[$ts] [chat-annotator] pin-windows error: $msg"
  try { [Console]::Error.WriteLine($line) } catch {}
  if ($errorLogPath) {
    try {
      $dir = [System.IO.Path]::GetDirectoryName($errorLogPath)
      if ($dir -and -not (Test-Path -LiteralPath $dir)) {
        [void][System.IO.Directory]::CreateDirectory($dir)
      }
      [System.IO.File]::AppendAllText($errorLogPath, "$line`r`n", $utf8NoBom)
    } catch {}
  }
}

function Write-PinTrace([string]$stage) {
  if (-not $traceEnabled -or -not $errorLogPath) { return }
  $ts = [DateTime]::UtcNow.ToString('o')
  $line = "[$ts] [chat-annotator] pin-windows trace: $stage"
  try {
    $dir = [System.IO.Path]::GetDirectoryName($errorLogPath)
    if ($dir -and -not (Test-Path -LiteralPath $dir)) {
      [void][System.IO.Directory]::CreateDirectory($dir)
    }
    [System.IO.File]::AppendAllText($errorLogPath, "$line`r`n", $utf8NoBom)
  } catch {}
}

try {
  $ErrorActionPreference = 'Stop'
  $raw = [System.IO.File]::ReadAllText($PayloadPath, [System.Text.Encoding]::UTF8)
  try { Remove-Item -LiteralPath $PayloadPath -Force -ErrorAction SilentlyContinue } catch {}
  if (-not $raw) { exit 0 }
  $p = $raw | ConvertFrom-Json

  if ($p.PSObject.Properties.Name -contains 'errorLogPath' -and $p.errorLogPath) {
    $errorLogPath = [string]$p.errorLogPath
  }
  if ($p.PSObject.Properties.Name -contains 'selfTestOut' -and $p.selfTestOut) {
    $traceEnabled = $true
  }
  Write-PinTrace 'start'

  Add-Type -AssemblyName PresentationFramework
  Add-Type -AssemblyName PresentationCore
  Add-Type -AssemblyName WindowsBase
  Write-PinTrace 'wpf_loaded'

  function New-Thickness([double]$l, [double]$t, [double]$r, [double]$b) {
    return New-Object System.Windows.Thickness($l, $t, $r, $b)
  }
  function New-Radius([double]$v) {
    return New-Object System.Windows.CornerRadius($v)
  }

  $conv = New-Object System.Windows.Media.BrushConverter
  function Safe-Brush([string]$val, [string]$fallback) {
    if ($val) {
      try {
        $br = $conv.ConvertFromString($val)
        if ($null -ne $br) { return $br }
      } catch {}
    }
    return $conv.ConvertFromString($fallback)
  }

  $isDark = ($p.theme -eq 'dark')
  $isEn = ($p.lang -eq 'en')
  $baseW = [Math]::Max(300, [Math]::Min(640, [double]$p.width))
  $hasComment = -not [string]::IsNullOrWhiteSpace([string]$p.comment)
  $hasContext = [bool]$p.hasContext

  $win = New-Object System.Windows.Window
  $win.Title = 'Chat Annotator Pin'
  $win.WindowStyle = [System.Windows.WindowStyle]::None
  $win.AllowsTransparency = $true
  $win.Background = [System.Windows.Media.Brushes]::Transparent
  $win.Topmost = $true
  $win.ShowInTaskbar = $false
  $win.ResizeMode = [System.Windows.ResizeMode]::NoResize
  $win.SizeToContent = [System.Windows.SizeToContent]::WidthAndHeight
  $win.WindowStartupLocation = [System.Windows.WindowStartupLocation]::CenterScreen
  Write-PinTrace 'win_created'

  $bgBrush = Safe-Brush $(if ($isDark) { '#151821' } else { '#FFFFFF' }) '#FFFFFF'
  $borderBrush = Safe-Brush $(if ($isDark) { '#26FFFFFF' } else { '#220F172A' }) '#220F172A'
  $textBrush = Safe-Brush $(if ($isDark) { '#F3F4F6' } else { '#18181B' }) '#18181B'
  $mutedBrush = Safe-Brush $(if ($isDark) { '#9CA3AF' } else { '#64748B' }) '#64748B'
  $codeBrush = Safe-Brush $(if ($isDark) { '#18FFFFFF' } else { '#100F172A' }) '#100F172A'
  $preBrush = Safe-Brush $(if ($isDark) { '#1C202C' } else { '#F6F8FB' }) '#F6F8FB'
  $strokeFallback = $(if ($isDark) { '#FBBF24' } else { '#B45309' })
  $fillFallback = $(if ($isDark) { '#3DF5B430' } else { '#B3FDE68A' })
  $hitTextFallback = $(if ($isDark) { '#FDE68A' } else { '#78350F' })
  $strokeColorRaw = $(if ($p.PSObject.Properties.Name -contains 'strokeColor') { [string]$p.strokeColor } else { '' })
  $fillArgbRaw = $(if ($p.PSObject.Properties.Name -contains 'fillColorArgb') { [string]$p.fillColorArgb } else { '' })
  $hitTextRaw = $(if ($p.PSObject.Properties.Name -contains 'hitTextColor') { [string]$p.hitTextColor } else { '' })
  $strokeBrush = Safe-Brush $strokeColorRaw $strokeFallback
  $fillBrush = Safe-Brush $fillArgbRaw $fillFallback
  $hitTextBrush = Safe-Brush $hitTextRaw $hitTextFallback

  $scaleTransform = New-Object System.Windows.Media.ScaleTransform(1.0, 1.0)
  $blurEffect = New-Object System.Windows.Media.Effects.BlurEffect
  $blurEffect.Radius = 5.5

  $outer = New-Object System.Windows.Controls.Border
  $outer.Margin = New-Thickness 12 12 12 12
  $outer.Width = $baseW
  $outer.CornerRadius = New-Radius 14
  $outer.BorderThickness = New-Thickness 1.5 1.5 1.5 1.5
  $outer.BorderBrush = $borderBrush
  $outer.Background = $bgBrush
  $outer.Cursor = [System.Windows.Input.Cursors]::SizeAll
  $outer.LayoutTransform = $scaleTransform
  $shadow = New-Object System.Windows.Media.Effects.DropShadowEffect
  $shadow.BlurRadius = 18
  $shadow.ShadowDepth = 4
  $shadow.Opacity = 0.25
  try { $outer.Effect = $shadow } catch {}
  Write-PinTrace 'brushes_ok'

  $rootGrid = New-Object System.Windows.Controls.Grid
  $rootGrid.Background = [System.Windows.Media.Brushes]::Transparent
  $stack = New-Object System.Windows.Controls.StackPanel
  $stack.Orientation = [System.Windows.Controls.Orientation]::Vertical

  # Accent bar
  $accent = New-Object System.Windows.Shapes.Rectangle
  $accent.Height = 2.5
  $accent.Fill = $strokeBrush
  [void]$stack.Children.Add($accent)

  $contentPanel = New-Object System.Windows.Controls.StackPanel
  $contentPanel.Margin = New-Thickness 20 16 20 16
  $contentPanel.Background = [System.Windows.Media.Brushes]::Transparent

  $ctxElements = New-Object System.Collections.ArrayList
  $hitRuns = New-Object System.Collections.ArrayList
  $ctxMaxW = [Math]::Max(180, $baseW - 44)
  $bulletStr = ([string][char]0x2022) + ' '
  $closeStr = [string][char]0x00D7

  $blocksList = @()
  if ($p.PSObject.Properties.Name -contains 'blocks' -and $null -ne $p.blocks) {
    $blocksList = @($p.blocks)
  }

  foreach ($blk in $blocksList) {
    if (-not $blk -or -not ($blk.PSObject.Properties.Name -contains 'runs') -or -not $blk.runs) { continue }
    $tb = New-Object System.Windows.Controls.TextBlock
    $tb.TextWrapping = [System.Windows.TextWrapping]::Wrap
    $blkTag = [string]$blk.tag
    $tb.FontSize = $(if ($blkTag -eq 'h') { 15.5 } elseif ($blkTag -eq 'pre') { 12.5 } else { 14 })
    $tb.LineHeight = $(if ($blkTag -eq 'pre') { 20 } else { 25 })
    $tb.Foreground = $textBrush
    $tb.Margin = New-Thickness 0 0 0 6
    if ($blkTag -eq 'h') { $tb.FontWeight = [System.Windows.FontWeights]::Bold }
    if ($blkTag -eq 'pre') { $tb.FontFamily = New-Object System.Windows.Media.FontFamily('Consolas, Menlo, monospace') }

    if ($blkTag -eq 'li') {
      $bul = New-Object System.Windows.Controls.TextBlock
      $bul.Text = $bulletStr
      $bul.Foreground = $mutedBrush
      if ($hasContext) {
        $bul.Effect = $blurEffect
        $bul.Opacity = 0.45
      }
      [void]$ctxElements.Add($bul)
      [void]$tb.Inlines.Add((New-Object System.Windows.Documents.InlineUIContainer($bul)))
    }

    foreach ($run in @($blk.runs)) {
      if (-not $run -or [string]::IsNullOrEmpty([string]$run.text)) { continue }
      $isHit = [bool]$run.hit
      if ($isHit) {
        $r = New-Object System.Windows.Documents.Run([string]$run.text)
        $r.Background = $fillBrush
        $r.Foreground = $hitTextBrush
        if ($run.bold) { $r.FontWeight = [System.Windows.FontWeights]::Bold }
        else { $r.FontWeight = [System.Windows.FontWeights]::SemiBold }
        if ($run.italic) { $r.FontStyle = [System.Windows.FontStyles]::Italic }
        if ($run.code) { $r.FontFamily = New-Object System.Windows.Media.FontFamily('Consolas, monospace') }
        [void]$hitRuns.Add($r)
        [void]$tb.Inlines.Add($r)
      } else {
        $cTb = New-Object System.Windows.Controls.TextBlock
        $cTb.Text = [string]$run.text
        $cTb.TextWrapping = [System.Windows.TextWrapping]::Wrap
        $cTb.MaxWidth = $ctxMaxW
        $cTb.Foreground = $textBrush
        if ($run.bold) { $cTb.FontWeight = [System.Windows.FontWeights]::Bold }
        if ($run.italic) { $cTb.FontStyle = [System.Windows.FontStyles]::Italic }
        if ($run.code) {
          $cTb.FontFamily = New-Object System.Windows.Media.FontFamily('Consolas, monospace')
          $cTb.Background = $codeBrush
        }
        if ($hasContext) {
          $cTb.Effect = $blurEffect
          $cTb.Opacity = 0.45
        }
        [void]$ctxElements.Add($cTb)
        [void]$tb.Inlines.Add((New-Object System.Windows.Documents.InlineUIContainer($cTb)))
      }
    }

    if ($blkTag -eq 'pre') {
      $preWrap = New-Object System.Windows.Controls.Border
      $preWrap.Background = $preBrush
      $preWrap.BorderBrush = $borderBrush
      $preWrap.BorderThickness = New-Thickness 1 1 1 1
      $preWrap.CornerRadius = New-Radius 8
      $preWrap.Padding = New-Thickness 10 8 10 8
      $preWrap.Margin = New-Thickness 0 2 0 6
      $preWrap.Child = $tb
      [void]$contentPanel.Children.Add($preWrap)
    } else {
      [void]$contentPanel.Children.Add($tb)
    }
  }

  $scroll = New-Object System.Windows.Controls.ScrollViewer
  $scroll.MaxHeight = 520
  $scroll.Focusable = $false
  $scroll.Background = [System.Windows.Media.Brushes]::Transparent
  $scroll.VerticalScrollBarVisibility = [System.Windows.Controls.ScrollBarVisibility]::Auto
  $scroll.HorizontalScrollBarVisibility = [System.Windows.Controls.ScrollBarVisibility]::Disabled
  $scroll.Content = $contentPanel
  [void]$stack.Children.Add($scroll)

  if ($hasComment) {
    $cmtBorder = New-Object System.Windows.Controls.Border
    $cmtBorder.Padding = New-Thickness 20 8 20 10
    $cmtBorder.BorderThickness = New-Thickness 0 1 0 0
    $cmtBorder.BorderBrush = $borderBrush
    $cmtTb = New-Object System.Windows.Controls.TextBlock
    $cmtTb.Text = [string]$p.comment
    $cmtTb.TextWrapping = [System.Windows.TextWrapping]::Wrap
    $cmtTb.Foreground = $textBrush
    $cmtTb.FontSize = 12.5
    $cmtBorder.Child = $cmtTb
    [void]$stack.Children.Add($cmtBorder)
  }
  Write-PinTrace 'blocks_ok'

  [void]$rootGrid.Children.Add($stack)

  # Hover-only top-right toolbar
  $bar = New-Object System.Windows.Controls.Border
  $bar.HorizontalAlignment = [System.Windows.HorizontalAlignment]::Right
  $bar.VerticalAlignment = [System.Windows.VerticalAlignment]::Top
  $bar.Margin = New-Thickness 0 8 8 0
  $bar.CornerRadius = New-Radius 12
  $bar.BorderThickness = New-Thickness 1 1 1 1
  $bar.BorderBrush = $borderBrush
  $bar.Background = $bgBrush
  $bar.Padding = New-Thickness 4 2 4 2
  $bar.Cursor = [System.Windows.Input.Cursors]::Arrow
  $bar.Visibility = [System.Windows.Visibility]::Hidden

  $barPanel = New-Object System.Windows.Controls.StackPanel
  $barPanel.Orientation = [System.Windows.Controls.Orientation]::Horizontal

  function Make-Btn([string]$label) {
    $b = New-Object System.Windows.Controls.Button
    $b.Content = $label
    $b.Height = 22
    $b.Padding = New-Thickness 7 0 7 0
    $b.Margin = New-Thickness 2 0 2 0
    $b.FontSize = 11
    $b.Background = [System.Windows.Media.Brushes]::Transparent
    $b.Foreground = $textBrush
    $b.BorderThickness = New-Thickness 0 0 0 0
    $b.Cursor = [System.Windows.Input.Cursors]::Hand
    return $b
  }

  $lblFocus = $(if ($isEn) { 'Focus' } else { '' + [char]0x805A + [char]0x7126 })
  $lblClear = $(if ($isEn) { 'Original' } else { '' + [char]0x539F + [char]0x56FE })
  $lblCopy = $(if ($isEn) { 'Copy' } else { '' + [char]0x590D + [char]0x5236 })
  $lblCopied = $(if ($isEn) { 'Copied' } else { '' + [char]0x5DF2 + [char]0x590D + [char]0x5236 })
  $lblCopyImg = $(if ($isEn) { 'Copy Image' } else { '' + [char]0x590D + [char]0x5236 + [char]0x56FE + [char]0x7247 })

  if ($hasContext) {
    $btnFocus = Make-Btn $lblFocus
    $btnClear = Make-Btn $lblClear
    $btnFocus.FontWeight = [System.Windows.FontWeights]::Bold
    $btnFocus.Add_Click({
      foreach ($el in $ctxElements) { $el.Effect = $blurEffect; $el.Opacity = 0.45 }
      foreach ($hr in $hitRuns) { $hr.Background = $fillBrush; $hr.Foreground = $hitTextBrush }
      $btnFocus.FontWeight = [System.Windows.FontWeights]::Bold
      $btnClear.FontWeight = [System.Windows.FontWeights]::Normal
    })
    $btnClear.Add_Click({
      foreach ($el in $ctxElements) { $el.Effect = $null; $el.Opacity = 1.0 }
      foreach ($hr in $hitRuns) { $hr.Background = $fillBrush; $hr.Foreground = $hitTextBrush }
      $btnFocus.FontWeight = [System.Windows.FontWeights]::Normal
      $btnClear.FontWeight = [System.Windows.FontWeights]::Bold
    })
    [void]$barPanel.Children.Add($btnFocus)
    [void]$barPanel.Children.Add($btnClear)
  }

  $copyImageBlock = {
    $prevVis = $bar.Visibility
    $bar.Visibility = [System.Windows.Visibility]::Hidden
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
  [void]$barPanel.Children.Add($btnCopy)

  $btnClose = Make-Btn $closeStr
  $btnClose.Add_Click({ $win.Close() })
  [void]$barPanel.Children.Add($btnClose)

  $bar.Child = $barPanel
  [void]$rootGrid.Children.Add($bar)

  # Clean right-click menu: ONLY Copy Image (zero Reload)
  $ctxMenu = New-Object System.Windows.Controls.ContextMenu
  $miCopy = New-Object System.Windows.Controls.MenuItem
  $miCopy.Header = $lblCopyImg
  $miCopy.Add_Click($copyImageBlock)
  [void]$ctxMenu.Items.Add($miCopy)
  $outer.ContextMenu = $ctxMenu
  Write-PinTrace 'toolbar_ok'

  $outer.Child = $rootGrid
  $win.Content = $outer
  Write-PinTrace 'ui_built'

  function Test-IsInteractiveSource($src) {
    $cur = $src
    while ($null -ne $cur) {
      if (
        $cur -is [System.Windows.Controls.Primitives.ButtonBase] -or
        $cur -is [System.Windows.Controls.Primitives.ScrollBar] -or
        $cur -is [System.Windows.Controls.Primitives.Thumb] -or
        $cur -is [System.Windows.Controls.MenuItem]
      ) {
        return $true
      }
      if ($cur -is [System.Windows.Media.Visual] -or $cur -is [System.Windows.Media.Media3D.Visual3D]) {
        $cur = [System.Windows.Media.VisualTreeHelper]::GetParent($cur)
      } elseif ($cur -is [System.Windows.FrameworkContentElement]) {
        $cur = $cur.Parent
      } elseif ($cur -is [System.Windows.ContentElement]) {
        $cur = [System.Windows.LogicalTreeHelper]::GetParent($cur)
      } else {
        break
      }
    }
    return $false
  }

  $script:manualDragging = $false
  $script:dragStartScreenX = 0.0
  $script:dragStartScreenY = 0.0
  $script:dragStartLeft = 0.0
  $script:dragStartTop = 0.0
  $script:dragDpiScaleX = 1.0
  $script:dragDpiScaleY = 1.0
  $script:dragInitiatedCount = 0

  function Get-DpiScaleFromDevice() {
    try {
      $ps = [System.Windows.PresentationSource]::FromVisual($win)
      if ($null -ne $ps -and $null -ne $ps.CompositionTarget) {
        $m = $ps.CompositionTarget.TransformFromDevice
        return @{ x = [double]$m.M11; y = [double]$m.M22 }
      }
    } catch {}
    return @{ x = 1.0; y = 1.0 }
  }

  function Start-ManualDrag($mouseEventArgs) {
    $dpi = Get-DpiScaleFromDevice
    $script:dragDpiScaleX = $dpi.x
    $script:dragDpiScaleY = $dpi.y
    $ptScreen = $win.PointToScreen($mouseEventArgs.GetPosition($win))
    $script:dragStartScreenX = [double]$ptScreen.X
    $script:dragStartScreenY = [double]$ptScreen.Y
    $script:dragStartLeft = [double]$win.Left
    $script:dragStartTop = [double]$win.Top
    $script:manualDragging = $true
    [void]$outer.CaptureMouse()
  }

  function Stop-ManualDrag() {
    if (-not $script:manualDragging) { return }
    $script:manualDragging = $false
    try {
      if ($outer.IsMouseCaptured) { $outer.ReleaseMouseCapture() }
    } catch {}
  }

  $win.Add_MouseEnter({ $bar.Visibility = [System.Windows.Visibility]::Visible; $btnCopy.Content = $lblCopy })
  $win.Add_MouseLeave({ if (-not $script:manualDragging) { $bar.Visibility = [System.Windows.Visibility]::Hidden } })
  $win.Add_PreviewMouseLeftButtonDown({
    param($s, $e)
    if ($e.ChangedButton -ne [System.Windows.Input.MouseButton]::Left) { return }
    if (Test-IsInteractiveSource $e.OriginalSource) { return }
    $script:dragInitiatedCount += 1
    $e.Handled = $true
    if ([System.Windows.Input.Mouse]::LeftButton -eq [System.Windows.Input.MouseButtonState]::Pressed) {
      try {
        $win.DragMove()
        return
      } catch {
        Write-PinError "dragmove fallback: $($_.Exception.Message)"
      }
      try {
        Start-ManualDrag $e
      } catch {
        Write-PinError "manual drag failed: $($_.Exception.Message)"
      }
    }
  })
  $outer.Add_PreviewMouseMove({
    param($s, $e)
    if (-not $script:manualDragging) { return }
    if ($e.LeftButton -ne [System.Windows.Input.MouseButtonState]::Pressed) {
      Stop-ManualDrag
      return
    }
    try {
      $ptScreen = $win.PointToScreen($e.GetPosition($win))
      $dx = ([double]$ptScreen.X - $script:dragStartScreenX) * $script:dragDpiScaleX
      $dy = ([double]$ptScreen.Y - $script:dragStartScreenY) * $script:dragDpiScaleY
      $win.Left = $script:dragStartLeft + $dx
      $win.Top = $script:dragStartTop + $dy
      $e.Handled = $true
    } catch {
      Write-PinError "manual drag move failed: $($_.Exception.Message)"
      Stop-ManualDrag
    }
  })
  $outer.Add_PreviewMouseLeftButtonUp({
    param($s, $e)
    if ($script:manualDragging) {
      Stop-ManualDrag
      $e.Handled = $true
    }
  })
  $outer.Add_LostMouseCapture({
    Stop-ManualDrag
  })
  $win.Add_PreviewKeyDown({
    param($s, $e)
    if ($e.Key -eq [System.Windows.Input.Key]::Escape) { $win.Close() }
  })

  # Scroll wheel -> smooth vector zoom (60% - 240%)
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
  }

  $win.Add_Closed({
    try { if ($hb) { $hb.Stop() } } catch {}
    Write-PinTrace 'closed'
    [System.Windows.Threading.Dispatcher]::ExitAllFrames()
  })

  # Optional CI self-test hook: capture actual Win32 + WPF visibility state, write JSON, and close cleanly
  $selfTestMs = 0
  $selfTestOut = ''
  if ($p.PSObject.Properties.Name -contains 'selfTestMs') {
    [void][int]::TryParse([string]$p.selfTestMs, [ref]$selfTestMs)
  }
  if ($p.PSObject.Properties.Name -contains 'selfTestOut' -and $p.selfTestOut) {
    $selfTestOut = [string]$p.selfTestOut
  }
  if ($selfTestMs -gt 0 -and $selfTestOut) {
    $stTimer = New-Object System.Windows.Threading.DispatcherTimer
    $stTimer.Interval = [TimeSpan]::FromMilliseconds($selfTestMs)
    $stTimer.Add_Tick({
      try {
        $stTimer.Stop()
        Write-PinTrace 'selftest_tick'
        $hwndCheck = (New-Object System.Windows.Interop.WindowInteropHelper($win)).Handle
        $w32Vis = $false
        $movedOk = $false
        if ($hwndCheck -ne [IntPtr]::Zero) {
          try {
            if (-not ('AgPin.U32' -as [type])) {
              Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd); [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, [Out] int[] lpRect);' -Name U32 -Namespace AgPin -ErrorAction Stop | Out-Null
            }
            $w32Vis = [bool][AgPin.U32]::IsWindowVisible($hwndCheck)
            $leftBefore = [double]$win.Left
            $topBefore = [double]$win.Top
            $rBefore = New-Object int[] 4
            $rAfter = New-Object int[] 4
            [void][AgPin.U32]::GetWindowRect($hwndCheck, $rBefore)
            if ((-not [double]::IsNaN($leftBefore)) -and (-not [double]::IsNaN($topBefore))) {
              $win.Left = $leftBefore + 48
              $win.Top = $topBefore + 32
              $win.UpdateLayout()
              [void][AgPin.U32]::GetWindowRect($hwndCheck, $rAfter)
              $movedOk = ($rAfter[0] -gt $rBefore[0]) -and ($rAfter[1] -gt $rBefore[1])
            }
          } catch {
            Write-PinError "selftest win32 check: $($_.Exception.Message)"
          }
        }
        $bodyTarget = $(if ($contentPanel.Children.Count -gt 0) { $contentPanel.Children[0] } else { $outer })
        $bodyVisualDraggable = (-not (Test-IsInteractiveSource $bodyTarget))
        $hitRunDraggable = $true
        if ($hitRuns.Count -gt 0) {
          try {
            $hitRunDraggable = (-not (Test-IsInteractiveSource $hitRuns[0]))
          } catch {
            $hitRunDraggable = $false
            Write-PinError "selftest hitRun check: $($_.Exception.Message)"
          }
        }
        $bodyDraggable = $bodyVisualDraggable -and $hitRunDraggable
        $buttonExcluded = (Test-IsInteractiveSource $btnClose) -and (Test-IsInteractiveSource $btnCopy)
        $dragBefore = $script:dragInitiatedCount
        $mouseDev = [System.Windows.Input.Mouse]::PrimaryDevice
        $bodyDown = New-Object System.Windows.Input.MouseButtonEventArgs($mouseDev, 0, [System.Windows.Input.MouseButton]::Left)
        $bodyDown.RoutedEvent = [System.Windows.Input.Mouse]::PreviewMouseDownEvent
        $bodyTarget.RaiseEvent($bodyDown)
        $dragAfterBody = $script:dragInitiatedCount
        $btnDown = New-Object System.Windows.Input.MouseButtonEventArgs($mouseDev, 0, [System.Windows.Input.MouseButton]::Left)
        $btnDown.RoutedEvent = [System.Windows.Input.Mouse]::PreviewMouseDownEvent
        $btnClose.RaiseEvent($btnDown)
        $dragAfterBtn = $script:dragInitiatedCount
        $dragBodyTriggered = ($dragAfterBody -eq ($dragBefore + 1)) -and ([bool]$bodyDown.Handled)
        $dragButtonIgnored = ($dragAfterBtn -eq $dragAfterBody) -and (-not [bool]$btnDown.Handled)
        $labelsOk = if ($isEn) {
          ($lblFocus -eq 'Focus' -and $lblClear -eq 'Original' -and $lblCopy -eq 'Copy' -and $lblCopied -eq 'Copied' -and $lblCopyImg -eq 'Copy Image')
        } else {
          ($lblFocus.Length -eq 2 -and $lblClear.Length -eq 2 -and $lblCopy.Length -eq 2 -and $lblCopied.Length -eq 3 -and $lblCopyImg.Length -eq 4)
        }
        $report = @{
          isVisible = [bool]$win.IsVisible
          win32Visible = $w32Vis
          topmost = [bool]$win.Topmost
          labelsOk = [bool]$labelsOk
          scrollFocusable = [bool]$scroll.Focusable
          bodyDraggable = [bool]$bodyDraggable
          buttonExcluded = [bool]$buttonExcluded
          dragBodyTriggered = [bool]$dragBodyTriggered
          dragButtonIgnored = [bool]$dragButtonIgnored
          movedOk = [bool]$movedOk
          width = [Math]::Round($win.ActualWidth)
          height = [Math]::Round($win.ActualHeight)
          hasHwnd = ($hwndCheck -ne [IntPtr]::Zero)
        } | ConvertTo-Json -Compress
        $stDir = [System.IO.Path]::GetDirectoryName($selfTestOut)
        if ($stDir -and -not (Test-Path -LiteralPath $stDir)) {
          [void][System.IO.Directory]::CreateDirectory($stDir)
        }
        [System.IO.File]::WriteAllText($selfTestOut, $report, $utf8NoBom)
        Write-PinTrace 'selftest_written'
        $win.Close()
      } catch {
        Write-PinError "selftest tick: $($_.Exception.Message)"
        try { $win.Close() } catch {}
      }
    })
    $stTimer.Start()
  }

  # Pure-WPF double-reveal: defeats one-shot STARTF_USESHOWWINDOW=SW_HIDE without slow csc.exe startup
  $win.Show()
  $win.Hide()
  $win.Show()
  $win.Topmost = $false
  $win.Topmost = $true
  [void]$win.Activate()
  Write-PinTrace 'shown'

  Write-PinTrace 'dispatcher_enter'
  [System.Windows.Threading.Dispatcher]::Run()
} catch {
  $lineNo = $_.InvocationInfo.ScriptLineNumber
  Write-PinError "$($_.Exception.Message) (line $lineNo)"
  exit 1
}
