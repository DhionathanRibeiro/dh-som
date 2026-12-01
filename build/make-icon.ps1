# Desenha o ícone do DH Som: três faders brancos sobre um quadrado escuro arredondado
Add-Type -AssemblyName System.Drawing
function RoundRect($g, $x, $y, $w, $h, $r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.AddArc($x, $y, 2*$r, 2*$r, 180, 90); $p.AddArc($x+$w-2*$r, $y, 2*$r, 2*$r, 270, 90)
  $p.AddArc($x+$w-2*$r, $y+$h-2*$r, 2*$r, 2*$r, 0, 90); $p.AddArc($x, $y+$h-2*$r, 2*$r, 2*$r, 90, 90); $p.CloseFigure(); $p
}
function Draw($size, $out, $withBg) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.Clear([System.Drawing.Color]::Transparent)
  $s = $size / 256.0
  if ($withBg) {
    $bg = RoundRect $g (8*$s) (8*$s) (240*$s) (240*$s) (56*$s)
    $br = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.PointF 0,0), (New-Object System.Drawing.PointF 0,$size), ([System.Drawing.Color]::FromArgb(255,52,52,62)), ([System.Drawing.Color]::FromArgb(255,18,18,24))
    $g.FillPath($br, $bg)
  }
  $white = [System.Drawing.Color]::White
  $pen = New-Object System.Drawing.Pen $white, ([Math]::Max(1.5, 14*$s))
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'
  $knobs = @(150, 92, 128)
  for ($i = 0; $i -lt 3; $i++) {
    $x = (80 + $i*48) * $s
    $g.DrawLine($pen, $x, 64*$s, $x, 192*$s)
    $k = RoundRect $g ($x - 20*$s) (($knobs[$i]-13)*$s) (40*$s) (26*$s) (10*$s)
    $g.FillPath((New-Object System.Drawing.SolidBrush $white), $k)
    if ($withBg) { $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,30,30,38))), ($x-11*$s), ($knobs[$i]-2*$s)*1, 22*$s, [Math]::Max(1,4*$s)) }
  }
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
}
$dir = $args[0]
foreach ($n in 16,24,32,48,64,128,256) { Draw $n (Join-Path $dir "i$n.png") $true }
Draw 256 (Join-Path $dir "icon.png") $true
Draw 256 (Join-Path $dir "logo.png") $false
