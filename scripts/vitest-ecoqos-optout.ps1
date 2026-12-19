param([Parameter(Mandatory = $true)][int]$RootPid)
# Opt the vitest main process, this helper and every descendant process out of Windows
# EcoQoS (power throttling), so the test workers are never confined to the E-cores.
# SetProcessInformation(ProcessPowerThrottling, ControlMask = EXECUTION_SPEED, StateMask = 0)
# is the documented way to opt out. The state is not inherited by child processes, so the
# helper repeats it for every new descendant. It exits when the vitest main process exits.
# Evidence: .agents/tasks/test-timeouts/diagnosis.md
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class QosOptOut {
  [StructLayout(LayoutKind.Sequential)] struct PPT { public uint Version; public uint ControlMask; public uint StateMask; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct PE32 {
    public uint dwSize, cntUsage, th32ProcessID; public IntPtr th32DefaultHeapID; public uint th32ModuleID, cntThreads, th32ParentProcessID;
    public int pcPriClassBase; public uint dwFlags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szExeFile; }
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint a, bool i, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern bool SetProcessInformation(IntPtr h, int cls, ref PPT info, int size);
  [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr s, ref PE32 e);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr s, ref PE32 e);
  static bool OptOut(int pid) {
    IntPtr h = OpenProcess(0x0200, false, pid); if (h == IntPtr.Zero) return false;
    PPT p = new PPT(); p.Version = 1; p.ControlMask = 1; p.StateMask = 0;
    bool ok = SetProcessInformation(h, 4, ref p, Marshal.SizeOf(p)); CloseHandle(h); return ok;
  }
  // Pass 1: the root and its descendants; returns false once the root is gone.
  public static bool Pass(int root, HashSet<int> done) {
    var parent = new Dictionary<int, int>();
    IntPtr s = CreateToolhelp32Snapshot(2, 0);
    PE32 e = new PE32(); e.dwSize = (uint)Marshal.SizeOf(typeof(PE32));
    if (Process32FirstW(s, ref e)) { do { parent[(int)e.th32ProcessID] = (int)e.th32ParentProcessID; } while (Process32NextW(s, ref e)); }
    CloseHandle(s);
    if (!parent.ContainsKey(root)) return false;
    foreach (var kv in parent) {
      if (done.Contains(kv.Key)) continue;
      int cur = kv.Key, hops = 0;
      while (hops++ < 32 && cur != root && parent.TryGetValue(cur, out cur)) { }
      if (cur == root) { done.Add(kv.Key); OptOut(kv.Key); }
    }
    return true;
  }
  public static void Self(int root, int me) { OptOut(root); OptOut(me); }
}
'@
$done = New-Object 'System.Collections.Generic.HashSet[int]'
[QosOptOut]::Self($RootPid, $PID)
while ([QosOptOut]::Pass($RootPid, $done)) { Start-Sleep -Milliseconds 100 }
