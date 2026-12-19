# Needle - Windows media bridge.
# Reads the system "Now Playing" session (Spotify, Apple Music, browsers, etc.)
# and prints one JSON line per update. Accepts commands on stdin:
#   toggle | next | prev | seek <seconds>
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::InputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$type) {
  $t = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
  $t.Wait(-1) | Out-Null
  $t.Result
}

[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null

# System controls (volume, output devices, per-app volume, taskbar) — see win-sys.cs
$sysOk = $false
try {
  Add-Type -TypeDefinition (Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'win-sys.cs')) -Language CSharp -ErrorAction Stop
  $sysOk = $true
} catch { [Console]::Error.WriteLine("win-sys: " + $_.Exception.Message) }

# Screen brightness (laptop / built-in screens only)
$brightOk = $true
function Get-Brightness {
  if (-not $script:brightOk) { return $null }
  try { return [int]((Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1).CurrentBrightness) }
  catch { $script:brightOk = $false; return $null }
}
function Set-Brightness([int]$v) {
  try { Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]0; Brightness = [byte]([Math]::Max(0, [Math]::Min(100, $v))) } | Out-Null } catch {}
}

$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$lastKey = ''
$lastArt = $null
$artTries = 0
$audioTick = 0
$brightTick = 0

[Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
function Read-Thumb($thumb) {
  if ($null -eq $thumb) { return $null }
  $bytes = $null
  try {
    $st = Await ($thumb.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    if ($st.Size -gt 0) {
      $reader = [Windows.Storage.Streams.DataReader]::new($st.GetInputStreamAt(0))
      $null = Await ($reader.LoadAsync([uint32]$st.Size)) ([uint32])
      $bytes = New-Object byte[] ([int]$st.Size)
      $reader.ReadBytes($bytes)
      $reader.Dispose()
    }
  } catch { $bytes = $null }
  if ($null -eq $bytes -or $bytes.Length -lt 16) {
    try {   # fallback: .NET stream bridge
      $st = Await ($thumb.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
      $net = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($st)
      $ms = New-Object System.IO.MemoryStream
      $net.CopyTo($ms)
      $bytes = $ms.ToArray()
    } catch { return $null }
  }
  if ($bytes.Length -lt 16) { return $null }
  $mime = 'image/png'
  if ($bytes[0] -eq 0xFF -and $bytes[1] -eq 0xD8) { $mime = 'image/jpeg' }
  elseif ($bytes[0] -eq 0x52 -and $bytes[8] -eq 0x57) { $mime = 'image/webp' }
  return "data:$mime;base64," + [Convert]::ToBase64String($bytes)
}
# A StreamReader over the raw stdin stream reads truly asynchronously
# ([Console]::In.ReadLineAsync blocks on .NET Framework).
$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), [System.Text.Encoding]::UTF8)
$readTask = $stdin.ReadLineAsync()

while ($true) {
  # ---- commands from Needle ----
  while ($readTask.IsCompleted) {
    $cmd = $readTask.Result
    if ($null -eq $cmd) { exit 0 }
    $s = $mgr.GetCurrentSession()
    if ($s) {
      $parts = $cmd.Trim().Split(' ')
      switch ($parts[0]) {
        'toggle' { $null = $s.TryTogglePlayPauseAsync() }
        'next'   { $null = $s.TrySkipNextAsync() }
        'prev'   { $null = $s.TrySkipPreviousAsync() }
        'seek'   { $null = $s.TryChangePlaybackPositionAsync([long]([double]$parts[1] * 10000000)) }
      }
    }
    $parts = $cmd.Trim().Split(' ')
    try {
      switch ($parts[0]) {
        'vol'    { if ($sysOk) { [NeedleSys.Audio]::SetVolume([float]$parts[1]) } }
        'mute'   { if ($sysOk) { [NeedleSys.Audio]::SetMute($parts[1] -eq '1') } }
        'dev'    { if ($sysOk) { [NeedleSys.Audio]::SetDefault($cmd.Trim().Substring(4)) }; $audioTick = 0 }
        'appvol' { if ($sysOk) { [NeedleSys.Audio]::SetAppVolume([int]$parts[1], [float]$parts[2]) } }
        'bright' { Set-Brightness ([int]$parts[1]); $brightTick = 0 }
        'tb'     { if ($sysOk) { [NeedleSys.Taskbar]::Configure($parts[1] -eq '1', [int]$parts[2], [uint32]$parts[3], [int]$parts[4], [uint32]$parts[5], $parts[6] -eq '1', [int]$parts[7], [uint32]$parts[8], $parts[9] -eq '1', $parts[10] -eq '1', $parts[11] -eq '1', $parts[12] -eq '1', [int]$parts[13]) } }
        'audio'  { $audioTick = 0 }
      }
    } catch {}
    $readTask = $stdin.ReadLineAsync()
  }

  # ---- current session ----
  $out = @{ ok = $true; t = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
  if ($sysOk) {
    try { $out.volume = [NeedleSys.Audio]::Volume(); $out.muted = [NeedleSys.Audio]::Muted() } catch {}
    $out.fullscreen = [NeedleSys.Taskbar]::Fullscreen
    if ($audioTick -le 0) {
      $audioTick = 4
      try {
        $out.devices = @([NeedleSys.Audio]::Devices() | ForEach-Object { @{ id = $_.id; name = $_.name; def = $_.def } })
        $out.apps = @([NeedleSys.Audio]::Apps() | ForEach-Object { @{ pid = $_.pid; name = $_.name; vol = $_.vol; mute = $_.mute; sys = $_.sys } })
      } catch {}
    }
    $audioTick--
  }
  if ($brightTick -le 0) { $brightTick = 10; $b = Get-Brightness; if ($null -ne $b) { $out.brightness = $b } }
  $brightTick--
  $s = $mgr.GetCurrentSession()
  if ($s) {
    $p = Await ($s.TryGetMediaPropertiesAsync()) $propsType
    $pb = $s.GetPlaybackInfo()
    $tl = $s.GetTimelineProperties()
    $playing = ($pb.PlaybackStatus.ToString() -eq 'Playing')
    $pos = $tl.Position.TotalSeconds
    if ($playing -and $tl.LastUpdatedTime.Year -gt 2000) {
      $pos += ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalSeconds
    }
    $key = "$($p.Title)|$($p.Artist)|$($s.SourceAppUserModelId)"
    if ($key -ne $lastKey) {
      $lastKey = $key; $lastArt = $null; $artTries = 0
      $out.newTrack = $true
    }
    # Apps often publish the title before the cover, so keep trying for a few seconds.
    if ($null -eq $lastArt -and $artTries -lt 12) {
      $artTries++
      $lastArt = Read-Thumb $p.Thumbnail
      if ($lastArt) { $out.art = $lastArt; $out.newArt = $true }
    }
    $out.title = $p.Title
    $out.artist = $p.Artist
    $out.album = $p.AlbumTitle
    $out.app = $s.SourceAppUserModelId
    $out.playing = $playing
    $out.position = $pos
    $out.duration = $tl.EndTime.TotalSeconds
  } else {
    $lastKey = ''
  }
  [Console]::Out.WriteLine(($out | ConvertTo-Json -Compress -Depth 3))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 500
}
