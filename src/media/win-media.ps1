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

# System volume through Core Audio (for the island's volume moment)
try {
Add-Type -TypeDefinition @'
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float fLevel, System.Guid pguidEventContext);
  int j();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int k(); int l(); int m(); int n();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, System.Guid pguidEventContext);
  int GetMute(out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref System.Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
public class NeedleAudio {
  static IAudioEndpointVolume Vol() {
    var e = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
    IMMDevice dev = null;
    Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out dev));
    IAudioEndpointVolume v = null; var id = typeof(IAudioEndpointVolume).GUID;
    Marshal.ThrowExceptionForHR(dev.Activate(ref id, 23, 0, out v));
    return v;
  }
  public static float Volume() { float v = -1; Vol().GetMasterVolumeLevelScalar(out v); return v; }
  public static bool Muted() { bool m = false; Vol().GetMute(out m); return m; }
}
'@
} catch {}

$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$lastKey = ''
$lastArt = $null
$artTries = 0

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
    $readTask = $stdin.ReadLineAsync()
  }

  # ---- current session ----
  $out = @{ ok = $true; t = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
  try { $out.volume = [NeedleAudio]::Volume(); $out.muted = [NeedleAudio]::Muted() } catch {}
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
