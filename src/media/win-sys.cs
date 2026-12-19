// Needle — Windows system controls, compiled at startup by win-media.ps1 (Add-Type).
// Kept to C# 5 so Windows PowerShell 5.1 can compile it.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace NeedleSys {

  // ------------------------------------------------------------------ Core Audio
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    [PreserveSig] int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
    [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
    [PreserveSig] int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice device);
  }
  [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceCollection {
    [PreserveSig] int GetCount(out int count);
    [PreserveSig] int Item(int index, out IMMDevice device);
  }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    [PreserveSig] int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
    [PreserveSig] int OpenPropertyStore(int access, out IPropertyStore store);
    [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
  }
  [Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPropertyStore {
    [PreserveSig] int GetCount(out int count);
    [PreserveSig] int GetAt(int index, out PropKey key);
    [PreserveSig] int GetValue(ref PropKey key, out PropVariant value);
  }
  [StructLayout(LayoutKind.Sequential)] struct PropKey { public Guid fmtid; public int pid; }
  [StructLayout(LayoutKind.Explicit, Size = 24)] struct PropVariant { [FieldOffset(0)] public short vt; [FieldOffset(8)] public IntPtr p; }

  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    [PreserveSig] int RegisterControlChangeNotify(IntPtr n);
    [PreserveSig] int UnregisterControlChangeNotify(IntPtr n);
    [PreserveSig] int GetChannelCount(out int c);
    [PreserveSig] int SetMasterVolumeLevel(float level, ref Guid ctx);
    [PreserveSig] int SetMasterVolumeLevelScalar(float level, ref Guid ctx);
    [PreserveSig] int GetMasterVolumeLevel(out float level);
    [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
    [PreserveSig] int SetChannelVolumeLevel(int ch, float level, ref Guid ctx);
    [PreserveSig] int SetChannelVolumeLevelScalar(int ch, float level, ref Guid ctx);
    [PreserveSig] int GetChannelVolumeLevel(int ch, out float level);
    [PreserveSig] int GetChannelVolumeLevelScalar(int ch, out float level);
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
  }
  [Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionManager2 {
    [PreserveSig] int GetAudioSessionControl(IntPtr a, int b, out IntPtr c);
    [PreserveSig] int GetSimpleAudioVolume(IntPtr a, int b, out IntPtr c);
    [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator e);
  }
  [Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionEnumerator {
    [PreserveSig] int GetCount(out int count);
    [PreserveSig] int GetSession(int index, out IAudioSessionControl2 session);
  }
  [Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionControl2 {
    [PreserveSig] int GetState(out int state);
    [PreserveSig] int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string name);
    [PreserveSig] int SetDisplayName(IntPtr a, IntPtr b);
    [PreserveSig] int GetIconPath(out IntPtr a);
    [PreserveSig] int SetIconPath(IntPtr a, IntPtr b);
    [PreserveSig] int GetGroupingParam(out Guid g);
    [PreserveSig] int SetGroupingParam(IntPtr a, IntPtr b);
    [PreserveSig] int RegisterAudioSessionNotification(IntPtr a);
    [PreserveSig] int UnregisterAudioSessionNotification(IntPtr a);
    [PreserveSig] int GetSessionIdentifier(out IntPtr a);
    [PreserveSig] int GetSessionInstanceIdentifier(out IntPtr a);
    [PreserveSig] int GetProcessId(out int pid);
    [PreserveSig] int IsSystemSoundsSession();
  }
  [Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ISimpleAudioVolume {
    [PreserveSig] int SetMasterVolume(float level, ref Guid ctx);
    [PreserveSig] int GetMasterVolume(out float level);
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
  }
  // Undocumented but long-standing: how Windows' own sound settings change the default device.
  [Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPolicyConfig {
    [PreserveSig] int GetMixFormat(); [PreserveSig] int GetDeviceFormat(); [PreserveSig] int ResetDeviceFormat();
    [PreserveSig] int SetDeviceFormat(); [PreserveSig] int GetProcessingPeriod(); [PreserveSig] int SetProcessingPeriod();
    [PreserveSig] int GetShareMode(); [PreserveSig] int SetShareMode(); [PreserveSig] int GetPropertyValue(); [PreserveSig] int SetPropertyValue();
    [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
  }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCo { }
  [ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")] class PolicyConfigCo { }

  public class Device { public string id; public string name; public bool def; }
  public class Session { public int pid; public string name; public float vol; public bool mute; public bool sys; }

  public static class Audio {
    static Guid Empty = Guid.Empty;
    static Guid IID_EPV = typeof(IAudioEndpointVolume).GUID;
    static Guid IID_ASM2 = typeof(IAudioSessionManager2).GUID;
    static PropKey FriendlyName = new PropKey { fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), pid = 14 };
    [DllImport("ole32.dll")] static extern int PropVariantClear(ref PropVariant pv);

    static IMMDeviceEnumerator Enum() { return (IMMDeviceEnumerator)(new MMDeviceEnumeratorCo()); }
    static IMMDevice DefaultDevice() { IMMDevice d; Marshal.ThrowExceptionForHR(Enum().GetDefaultAudioEndpoint(0, 1, out d)); return d; }
    static IAudioEndpointVolume Endpoint() {
      object o; Guid iid = IID_EPV;
      Marshal.ThrowExceptionForHR(DefaultDevice().Activate(ref iid, 23, IntPtr.Zero, out o));
      return (IAudioEndpointVolume)o;
    }
    static string Name(IMMDevice d) {
      IPropertyStore ps; if (d.OpenPropertyStore(0, out ps) != 0) return "";
      PropVariant v; PropKey k = FriendlyName;
      if (ps.GetValue(ref k, out v) != 0) return "";
      string s = v.vt == 31 ? Marshal.PtrToStringUni(v.p) : "";
      PropVariantClear(ref v);
      return s;
    }

    public static float Volume() { float v; Endpoint().GetMasterVolumeLevelScalar(out v); return v; }
    public static bool Muted() { bool m; Endpoint().GetMute(out m); return m; }
    public static void SetVolume(float v) { Guid g = Empty; Endpoint().SetMasterVolumeLevelScalar(Math.Max(0f, Math.Min(1f, v)), ref g); }
    public static void SetMute(bool m) { Guid g = Empty; Endpoint().SetMute(m, ref g); }

    public static List<Device> Devices() {
      List<Device> list = new List<Device>();
      string defId = ""; try { DefaultDevice().GetId(out defId); } catch { }
      IMMDeviceCollection col; if (Enum().EnumAudioEndpoints(0, 1, out col) != 0) return list;
      int n; col.GetCount(out n);
      for (int i = 0; i < n; i++) {
        IMMDevice d; if (col.Item(i, out d) != 0) continue;
        string id; d.GetId(out id);
        Device x = new Device(); x.id = id; x.name = Name(d); x.def = id == defId; list.Add(x);
      }
      return list;
    }
    public static void SetDefault(string id) {
      IPolicyConfig pc = (IPolicyConfig)(new PolicyConfigCo());
      for (int role = 0; role < 3; role++) pc.SetDefaultEndpoint(id, role);
    }

    static IAudioSessionEnumerator Sessions() {
      object o; Guid iid = IID_ASM2;
      Marshal.ThrowExceptionForHR(DefaultDevice().Activate(ref iid, 23, IntPtr.Zero, out o));
      IAudioSessionEnumerator e; Marshal.ThrowExceptionForHR(((IAudioSessionManager2)o).GetSessionEnumerator(out e));
      return e;
    }
    public static List<Session> Apps() {
      List<Session> list = new List<Session>();
      HashSet<int> seen = new HashSet<int>();
      IAudioSessionEnumerator e = Sessions();
      int n; e.GetCount(out n);
      for (int i = 0; i < n; i++) {
        IAudioSessionControl2 c; if (e.GetSession(i, out c) != 0) continue;
        int state; c.GetState(out state);
        int pid; c.GetProcessId(out pid);
        bool sys = c.IsSystemSoundsSession() == 0;
        if (state == 2 && !sys) continue;          // expired
        if (!sys && (pid == 0 || seen.Contains(pid))) continue;
        Session s = new Session(); s.pid = sys ? 0 : pid; s.sys = sys;
        if (sys) s.name = "System Sounds";
        else { try { s.name = Process.GetProcessById(pid).ProcessName + ".exe"; } catch { continue; } }
        ISimpleAudioVolume v = (ISimpleAudioVolume)c;
        v.GetMasterVolume(out s.vol); v.GetMute(out s.mute);
        seen.Add(pid); list.Add(s);
      }
      return list;
    }
    public static void SetAppVolume(int pid, float vol) {
      IAudioSessionEnumerator e = Sessions();
      int n; e.GetCount(out n);
      for (int i = 0; i < n; i++) {
        IAudioSessionControl2 c; if (e.GetSession(i, out c) != 0) continue;
        int p; c.GetProcessId(out p);
        bool sys = c.IsSystemSoundsSession() == 0;
        if ((pid == 0 && sys) || (pid != 0 && p == pid)) {
          Guid g = Empty; ((ISimpleAudioVolume)c).SetMasterVolume(Math.Max(0f, Math.Min(1f, vol)), ref g);
        }
      }
    }
  }

  // ------------------------------------------------------------------ Taskbar + windows
  public static class Taskbar {
    [StructLayout(LayoutKind.Sequential)] struct AccentPolicy { public int AccentState; public int AccentFlags; public int GradientColor; public int AnimationId; }
    [StructLayout(LayoutKind.Sequential)] struct CompositionData { public int Attribute; public IntPtr Data; public int SizeOfData; }
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public int dwFlags; }
    delegate bool EnumProc(IntPtr h, IntPtr l);

    [DllImport("user32.dll")] static extern int SetWindowCompositionAttribute(IntPtr h, ref CompositionData d);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string name);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string name);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder sb, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder sb, int n);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, int flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int idx);
    [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int val, int size);

    // per state: style (0 normal, 1 opaque, 2 clear, 3 blur, 4 acrylic), colour 0xAARRGGBB, enabled
    static int[] style = new int[] { 0, 0, 0 };          // empty, open, maximized
    static uint[] color = new uint[] { 0, 0, 0 };
    static bool[] on = new bool[] { false, false, false };
    static bool enabled = false, normalOnStart = false, normalOnSearch = false, normalOnTaskView = false;
    static int myPid = 0;
    static Timer timer;
    static int tick = 0, cachedState = 0, lastStyle = -1;
    public static volatile bool Fullscreen = false;

    public static void Configure(bool en, int s0, uint c0, int s1, uint c1, bool on1, int s2, uint c2, bool on2, bool start, bool search, bool tv, int needlePid) {
      lock (style) {
        style[0] = s0; color[0] = c0; on[0] = true;
        style[1] = s1; color[1] = c1; on[1] = on1;
        style[2] = s2; color[2] = c2; on[2] = on2;
        normalOnStart = start; normalOnSearch = search; normalOnTaskView = tv; myPid = needlePid;
        bool was = enabled; enabled = en;
        if (was && !en) { Apply(0, 0); lastStyle = 0; }   // hand the taskbar back to Windows
      }
      if (timer == null) timer = new Timer(Tick, null, 0, 40);
    }

    static string Cls(IntPtr h) { StringBuilder sb = new StringBuilder(256); GetClassName(h, sb, 256); return sb.ToString(); }
    static string Title(IntPtr h) { StringBuilder sb = new StringBuilder(256); GetWindowText(h, sb, 256); return sb.ToString(); }

    static void Apply(int st, uint argb) {
      AccentPolicy a = new AccentPolicy();
      // AccentState: 0 off, 1 gradient (opaque), 2 transparent gradient, 3 blur, 4 acrylic
      a.AccentState = st == 0 ? 0 : st == 1 ? 1 : st == 2 ? 2 : st == 3 ? 3 : 4;
      a.AccentFlags = st == 2 || st == 4 ? 2 : 0;
      uint alpha = (argb >> 24) & 0xFF, r = (argb >> 16) & 0xFF, g = (argb >> 8) & 0xFF, b = argb & 0xFF;
      if (st == 4 && alpha == 0) alpha = 1;               // acrylic glitches with zero alpha
      if (st == 1) alpha = 255;
      a.GradientColor = unchecked((int)((alpha << 24) | (b << 16) | (g << 8) | r));
      int size = Marshal.SizeOf(a);
      IntPtr p = Marshal.AllocHGlobal(size);
      try {
        Marshal.StructureToPtr(a, p, false);
        CompositionData d = new CompositionData(); d.Attribute = 19; d.Data = p; d.SizeOfData = size;
        IntPtr main = FindWindow("Shell_TrayWnd", null);
        if (main != IntPtr.Zero) SetWindowCompositionAttribute(main, ref d);
        IntPtr sec = IntPtr.Zero;
        while ((sec = FindWindowEx(IntPtr.Zero, sec, "Shell_SecondaryTrayWnd", null)) != IntPtr.Zero) SetWindowCompositionAttribute(sec, ref d);
      } finally { Marshal.FreeHGlobal(p); }
    }

    static void Normal() { if (lastStyle != 0) { Apply(0, 0); lastStyle = 0; } }

    static bool Cloaked(IntPtr h) { int v; return DwmGetWindowAttribute(h, 14, out v, 4) == 0 && v != 0; }
    static bool Ignorable(IntPtr h) {
      string c = Cls(h);
      if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd") return true;
      int pid; GetWindowThreadProcessId(h, out pid);
      if (pid == myPid) return true;
      if ((GetWindowLong(h, -20) & 0x80) != 0) return true; // WS_EX_TOOLWINDOW
      return Title(h).Length == 0;
    }

    // 0 empty desktop, 1 a window is open, 2 a window is maximized
    static int DesktopState() {
      IntPtr tray = FindWindow("Shell_TrayWnd", null);
      IntPtr mon = MonitorFromWindow(tray, 2);
      int state = 0;
      EnumWindows(delegate (IntPtr h, IntPtr l) {
        if (!IsWindowVisible(h) || IsIconic(h) || Cloaked(h) || Ignorable(h)) return true;
        if (MonitorFromWindow(h, 2) != mon) return true;
        if (IsZoomed(h)) { state = 2; return false; }
        state = Math.Max(state, 1);
        return true;
      }, IntPtr.Zero);
      return state;
    }

    static bool IsFullscreen(IntPtr fg) {
      if (fg == IntPtr.Zero) return false;
      string c = Cls(fg);
      if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd") return false;
      int pid; GetWindowThreadProcessId(fg, out pid);
      if (pid == myPid) return false;
      RECT r; if (!GetWindowRect(fg, out r)) return false;
      MONITORINFO mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(mi);
      if (!GetMonitorInfo(MonitorFromWindow(fg, 2), ref mi)) return false;
      return r.Left <= mi.rcMonitor.Left && r.Top <= mi.rcMonitor.Top && r.Right >= mi.rcMonitor.Right && r.Bottom >= mi.rcMonitor.Bottom;
    }

    static void Tick(object _) {
      try {
        IntPtr fg = GetForegroundWindow();
        if (tick++ % 6 == 0) { Fullscreen = IsFullscreen(fg); }
        lock (style) {
          if (!enabled) return;
          string fc = Cls(fg), ft = Title(fg);
          bool startOpen = fc == "Windows.UI.Core.CoreWindow" && (ft == "Start" || ft.StartsWith("Start"));
          bool searchOpen = fc == "Windows.UI.Core.CoreWindow" && (ft == "Search" || ft.StartsWith("Search"));
          bool tvOpen = fc == "XamlExplorerHostIslandWindow" || fc == "MultitaskingViewFrame";
          if ((startOpen && normalOnStart) || (searchOpen && normalOnSearch) || (tvOpen && normalOnTaskView)) { Normal(); return; }
          if (tick % 6 == 1) cachedState = DesktopState();
          int s = cachedState;
          if (s == 2 && !on[2]) s = on[1] ? 1 : 0;
          if (s == 1 && !on[1]) s = 0;
          if (style[s] == 0) { Normal(); return; }
          Apply(style[s], color[s]); lastStyle = style[s];   // Explorer resets it, so keep it applied
        }
      } catch { }
    }
  }
}
