// DH Som — criado por Dhionathan Ribeiro. © 2026 Dhionathan Ribeiro. Gratuito e de código aberto; PROIBIDA A VENDA (veja LICENSE).
// Feito para ajudar as pessoas a ter uma internet e um computador melhores. O autor não autoriza a venda em nenhum momento.
// Ajudante de áudio do DH Som: conversa com o Core Audio do Windows.
// Lê comandos (uma linha, separados por TAB) na entrada e escreve JSON, uma linha por mensagem, na saída.
//   meters 1|0              liga/desliga o envio dos níveis (VU) a cada 50 ms
//   default <id>            torna o dispositivo a saída padrão
//   devvol <id> <0..1>      volume do dispositivo
//   devmute <id> 1|0
//   appvol <chave> <0..1>   volume de um app (todas as sessões dele)
//   appmute <chave> 1|0
//   refresh                 manda o estado de novo
using System;
using System.Collections.Generic;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace DhSom
{
    [StructLayout(LayoutKind.Sequential)]
    struct PropertyKey { public Guid fmtid; public int pid; public PropertyKey(Guid g, int p) { fmtid = g; pid = p; } }

    [StructLayout(LayoutKind.Sequential)]
    struct PropVariant { public ushort vt; public ushort r1, r2, r3; public IntPtr p; public int p2; }

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCom { }
    [ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")] class PolicyConfigCom { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator
    {
        [PreserveSig] int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
        [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
        [PreserveSig] int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice device);
    }

    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceCollection
    {
        [PreserveSig] int GetCount(out int count);
        [PreserveSig] int Item(int index, out IMMDevice device);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
        [PreserveSig] int OpenPropertyStore(int access, out IPropertyStore store);
        [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
        [PreserveSig] int GetState(out int state);
    }

    [ComImport, Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore
    {
        [PreserveSig] int GetCount(out int count);
        [PreserveSig] int GetAt(int index, out PropertyKey key);
        [PreserveSig] int GetValue(ref PropertyKey key, out PropVariant value);
    }

    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume
    {
        [PreserveSig] int RegisterControlChangeNotify(IntPtr notify);
        [PreserveSig] int UnregisterControlChangeNotify(IntPtr notify);
        [PreserveSig] int GetChannelCount(out int count);
        [PreserveSig] int SetMasterVolumeLevel(float db, ref Guid ctx);
        [PreserveSig] int SetMasterVolumeLevelScalar(float level, ref Guid ctx);
        [PreserveSig] int GetMasterVolumeLevel(out float db);
        [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
        [PreserveSig] int SetChannelVolumeLevel(int ch, float db, ref Guid ctx);
        [PreserveSig] int SetChannelVolumeLevelScalar(int ch, float level, ref Guid ctx);
        [PreserveSig] int GetChannelVolumeLevel(int ch, out float db);
        [PreserveSig] int GetChannelVolumeLevelScalar(int ch, out float level);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
        [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioMeterInformation
    {
        [PreserveSig] int GetPeakValue(out float peak);
    }

    [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionManager2
    {
        [PreserveSig] int GetAudioSessionControl(IntPtr guid, int flags, out IntPtr ctl);
        [PreserveSig] int GetSimpleAudioVolume(IntPtr guid, int flags, out IntPtr vol);
        [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator e);
    }

    [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionEnumerator
    {
        [PreserveSig] int GetCount(out int count);
        [PreserveSig] int GetSession(int index, out IAudioSessionControl2 session);
    }

    [ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionControl2
    {
        [PreserveSig] int GetState(out int state);
        [PreserveSig] int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string name);
        [PreserveSig] int SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string name, ref Guid ctx);
        [PreserveSig] int GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string path);
        [PreserveSig] int SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string path, ref Guid ctx);
        [PreserveSig] int GetGroupingParam(out Guid g);
        [PreserveSig] int SetGroupingParam(ref Guid g, ref Guid ctx);
        [PreserveSig] int RegisterAudioSessionNotification(IntPtr n);
        [PreserveSig] int UnregisterAudioSessionNotification(IntPtr n);
        [PreserveSig] int GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
        [PreserveSig] int GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
        [PreserveSig] int GetProcessId(out int pid);
        [PreserveSig] int IsSystemSoundsSession();
    }

    [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ISimpleAudioVolume
    {
        [PreserveSig] int SetMasterVolume(float level, ref Guid ctx);
        [PreserveSig] int GetMasterVolume(out float level);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
        [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    // Interface não documentada que o próprio Windows usa para trocar a saída padrão
    [ComImport, Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPolicyConfig
    {
        [PreserveSig] int GetMixFormat();
        [PreserveSig] int GetDeviceFormat();
        [PreserveSig] int ResetDeviceFormat();
        [PreserveSig] int SetDeviceFormat();
        [PreserveSig] int GetProcessingPeriod();
        [PreserveSig] int SetProcessingPeriod();
        [PreserveSig] int GetShareMode();
        [PreserveSig] int SetShareMode();
        [PreserveSig] int GetPropertyValue();
        [PreserveSig] int SetPropertyValue();
        [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
    }

    // Interface interna do Windows usada em Configurações > Volume do app e preferências de dispositivo
    // (Windows 11 e Windows 10 21H2 ou mais novo). Só os dois últimos métodos são usados; os outros guardam a posição.
    [ComImport, Guid("ab3d4648-e242-459f-b02f-541c70306324"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
    interface IAudioPolicyConfigFactory
    {
        int add_CtxVolumeChange(); int remove_CtxVolumeChanged(); int add_RingerVibrateStateChanged(); int remove_RingerVibrateStateChange();
        int SetVolumeGroupGainForId(); int GetVolumeGroupGainForId(); int GetActiveVolumeGroupForEndpointId(); int GetVolumeGroupsForEndpoint();
        int GetCurrentVolumeContext(); int SetVolumeGroupMuteForId(); int GetVolumeGroupMuteForId(); int SetRingerVibrateState();
        int GetRingerVibrateState(); int SetPreferredChatApplication(); int ResetPreferredChatApplication(); int GetPreferredChatApplication();
        int GetCurrentChatApplications(); int add_ChatContextChanged(); int remove_ChatContextChanged();
        [PreserveSig] int SetPersistedDefaultAudioEndpoint(int pid, int flow, int role, IntPtr deviceId);
        [PreserveSig] int GetPersistedDefaultAudioEndpoint(int pid, int flow, int role, out IntPtr deviceId);
        [PreserveSig] int ClearAllPersistedApplicationDefaultEndpoints();
    }

    class Device
    {
        public string Id, Name, Desc; public int Form; public bool IsDefault;
        public IAudioEndpointVolume Vol; public IAudioMeterInformation Meter;
    }

    class Session { public ISimpleAudioVolume Vol; public IAudioMeterInformation Meter; public int Prio; }

    class App
    {
        public string Key, Name, Exe, Route = ""; public bool System, Active;
        public List<int> Pids = new List<int>();
        public List<Session> Sessions = new List<Session>();
    }

    static class Program
    {
        const int eRender = 0, DEVICE_STATE_ACTIVE = 1, CLSCTX_ALL = 23;
        static Guid IID_EndpointVolume = typeof(IAudioEndpointVolume).GUID;
        static Guid IID_Meter = typeof(IAudioMeterInformation).GUID;
        static Guid IID_SessionManager2 = typeof(IAudioSessionManager2).GUID;
        static Guid Ctx = Guid.Empty;

        static readonly PropertyKey PKEY_FriendlyName = new PropertyKey(new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), 14);
        static readonly PropertyKey PKEY_DeviceDesc = new PropertyKey(new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), 2);
        static readonly PropertyKey PKEY_FormFactor = new PropertyKey(new Guid("1da5d803-d492-4edd-8c23-e0c0ffee7f0e"), 0);

        [DllImport("combase.dll", PreserveSig = false)] static extern void RoGetActivationFactory([MarshalAs(UnmanagedType.HString)] string classId, ref Guid iid, [MarshalAs(UnmanagedType.IInspectable)] out object factory);
        [DllImport("combase.dll", CharSet = CharSet.Unicode)] static extern int WindowsCreateString(string s, int len, out IntPtr h);
        [DllImport("combase.dll")] static extern int WindowsDeleteString(IntPtr h);
        [DllImport("combase.dll", CharSet = CharSet.Unicode)] static extern IntPtr WindowsGetStringRawBuffer(IntPtr h, out int len);
        [DllImport("ole32.dll")] static extern int PropVariantClear(ref PropVariant pv);
        [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(int access, bool inherit, int pid);
        [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder name, ref int size);

        static IMMDeviceEnumerator enumerator;
        static List<Device> devices = new List<Device>();
        static Dictionary<string, App> apps = new Dictionary<string, App>();
        static Dictionary<int, string[]> procCache = new Dictionary<int, string[]>(); // pid -> [chave, nome, exe]
        static bool meters;
        static IAudioPolicyConfigFactory routing; // null quando o Windows não tem a troca de saída por app
        const string MMDEV = @"\\?\SWD#MMDEVAPI#", RENDER_IFACE = "#{e6327cad-dcec-4949-ae8a-991e976a79d2}";
        static string lastState = "";
        static readonly ConcurrentQueue<string> inbox = new ConcurrentQueue<string>();
        static TextWriter output;

        [MTAThread]
        static void Main()
        {
            Thread.CurrentThread.CurrentCulture = CultureInfo.InvariantCulture;
            output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
            var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
            enumerator = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
            try
            {
                var iid = typeof(IAudioPolicyConfigFactory).GUID;
                object f;
                RoGetActivationFactory("Windows.Media.Internal.AudioPolicyConfig", ref iid, out f);
                routing = (IAudioPolicyConfigFactory)f;
            }
            catch { routing = null; }

            var reader = new Thread(() =>
            {
                string line;
                while ((line = input.ReadLine()) != null) inbox.Enqueue(line);
                Environment.Exit(0); // o app fechou: fecha junto
            }) { IsBackground = true };
            reader.Start();
            Media.Start();

            var clock = Stopwatch.StartNew();
            long nextRefresh = 0;
            while (true)
            {
                bool forced = false;
                string cmd;
                while (inbox.TryDequeue(out cmd)) { try { if (Handle(cmd)) forced = true; } catch (Exception e) { Send("{\"t\":\"err\",\"m\":" + Str(e.Message) + "}"); } }
                if (forced || clock.ElapsedMilliseconds >= nextRefresh)
                {
                    try { Refresh(forced); } catch (Exception e) { Send("{\"t\":\"err\",\"m\":" + Str(e.Message) + "}"); }
                    nextRefresh = clock.ElapsedMilliseconds + 1000;
                }
                if (meters) SendLevels();
                Thread.Sleep(meters ? 50 : 150);
            }
        }

        // Devolve true quando o estado deve ser mandado de novo na hora
        static bool Handle(string line)
        {
            var a = line.Split('\t');
            float level = 0;
            if (a.Length > 2 && float.TryParse(a[2], NumberStyles.Float, CultureInfo.InvariantCulture, out level)) level = Clamp(level);
            switch (a[0])
            {
                case "meters": meters = a[1] == "1"; return false;
                case "media": case "seek": Media.Command(a); return false;
                case "refresh": lastState = ""; return true;
                case "default":
                    var policy = (IPolicyConfig)new PolicyConfigCom();
                    for (int role = 0; role < 3; role++) policy.SetDefaultEndpoint(a[1], role); // console, multimídia e comunicação
                    Marshal.ReleaseComObject(policy);
                    return true;
                case "devvol": { var d = FindDevice(a[1]); if (d != null) d.Vol.SetMasterVolumeLevelScalar(level, ref Ctx); return true; }
                case "devmute": { var d = FindDevice(a[1]); if (d != null) d.Vol.SetMute(a[2] == "1", ref Ctx); return true; }
                case "appvol": { App x; if (apps.TryGetValue(a[1], out x)) foreach (var s in x.Sessions) s.Vol.SetMasterVolume(level, ref Ctx); return true; }
                case "route": { App x; if (routing != null && apps.TryGetValue(a[1], out x)) SetRoute(x, a.Length > 2 ? a[2] : ""); return true; }
                case "appmute": { App x; if (apps.TryGetValue(a[1], out x)) foreach (var s in x.Sessions) s.Vol.SetMute(a[2] == "1", ref Ctx); return true; }
            }
            return false;
        }

        static float Clamp(float v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
        static Device FindDevice(string id) { foreach (var d in devices) if (d.Id == id) return d; return null; }

        static void Refresh(bool forced)
        {
            foreach (var d in devices) { Release(d.Vol); Release(d.Meter); }
            foreach (var x in apps.Values) foreach (var s in x.Sessions) { Release(s.Vol); Release(s.Meter); }
            devices.Clear(); apps.Clear();

            string defaultId = null;
            IMMDevice def;
            if (enumerator.GetDefaultAudioEndpoint(eRender, 1, out def) == 0) { def.GetId(out defaultId); }

            var alive = new HashSet<int>();
            IMMDeviceCollection col;
            enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE, out col);
            int count; col.GetCount(out count);
            for (int i = 0; i < count; i++)
            {
                IMMDevice dev; col.Item(i, out dev);
                var d = new Device();
                dev.GetId(out d.Id);
                IPropertyStore store;
                if (dev.OpenPropertyStore(0, out store) == 0)
                {
                    d.Name = GetString(store, PKEY_FriendlyName);
                    d.Desc = GetString(store, PKEY_DeviceDesc);
                    d.Form = GetUInt(store, PKEY_FormFactor);
                    Release(store);
                }
                object o;
                dev.Activate(ref IID_EndpointVolume, CLSCTX_ALL, IntPtr.Zero, out o); d.Vol = (IAudioEndpointVolume)o;
                dev.Activate(ref IID_Meter, CLSCTX_ALL, IntPtr.Zero, out o); d.Meter = (IAudioMeterInformation)o;
                d.IsDefault = d.Id == defaultId;
                devices.Add(d);
                ReadSessions(dev, alive, d.IsDefault);
                Release(dev);
            }
            Release(col);
            if (def != null) Release(def);
            var gone = new List<int>();
            foreach (var pid in procCache.Keys) if (!alive.Contains(pid)) gone.Add(pid);
            foreach (var pid in gone) procCache.Remove(pid);
            foreach (var x in apps.Values) if (!x.System && x.Pids.Count > 0) x.Route = GetRoute(x.Pids[0]);

            var sb = new StringBuilder("{\"t\":\"state\",\"devices\":[");
            for (int i = 0; i < devices.Count; i++)
            {
                var d = devices[i]; float v; bool m;
                d.Vol.GetMasterVolumeLevelScalar(out v); d.Vol.GetMute(out m);
                if (i > 0) sb.Append(',');
                sb.Append("{\"id\":").Append(Str(d.Id)).Append(",\"name\":").Append(Str(d.Name)).Append(",\"desc\":").Append(Str(d.Desc))
                  .Append(",\"form\":").Append(d.Form).Append(",\"default\":").Append(d.IsDefault ? "true" : "false")
                  .Append(",\"vol\":").Append(Num(v)).Append(",\"mute\":").Append(m ? "true" : "false").Append('}');
            }
            sb.Append("],\"routing\":").Append(routing != null ? "true" : "false").Append(",\"apps\":[");
            bool first = true;
            foreach (var x in apps.Values)
            {
                float v; bool m;
                x.Sessions[0].Vol.GetMasterVolume(out v); x.Sessions[0].Vol.GetMute(out m);
                if (!first) sb.Append(','); first = false;
                sb.Append("{\"key\":").Append(Str(x.Key)).Append(",\"name\":").Append(Str(x.Name)).Append(",\"exe\":").Append(Str(x.Exe))
                  .Append(",\"system\":").Append(x.System ? "true" : "false").Append(",\"active\":").Append(x.Active ? "true" : "false").Append(",\"route\":").Append(Str(x.Route))
                  .Append(",\"vol\":").Append(Num(v)).Append(",\"mute\":").Append(m ? "true" : "false").Append('}');
            }
            sb.Append("]}");
            var json = sb.ToString();
            if (forced || json != lastState) { lastState = json; Send(json); }
        }

        static void ReadSessions(IMMDevice dev, HashSet<int> alive, bool isDefault)
        {
            object o;
            if (dev.Activate(ref IID_SessionManager2, CLSCTX_ALL, IntPtr.Zero, out o) != 0) return;
            var mgr = (IAudioSessionManager2)o;
            IAudioSessionEnumerator en;
            if (mgr.GetSessionEnumerator(out en) != 0) { Release(mgr); return; }
            int n; en.GetCount(out n);
            for (int i = 0; i < n; i++)
            {
                IAudioSessionControl2 s; en.GetSession(i, out s);
                int state; s.GetState(out state);
                int pid; s.GetProcessId(out pid);
                bool system = s.IsSystemSoundsSession() == 0;
                string[] info = system ? new[] { "system", "Sons do sistema", "" } : ProcInfo(pid);
                if (state == 2 || info == null) { Release(s); continue; } // sessão encerrada ou processo que já fechou
                alive.Add(pid);
                App x;
                if (!apps.TryGetValue(info[0], out x)) { x = new App { Key = info[0], Name = info[1], Exe = info[2], System = system }; apps[info[0]] = x; }
                if (state == 1) x.Active = true;
                if (!x.Pids.Contains(pid)) x.Pids.Add(pid);
                // ordem: tocando, depois na saída padrão, depois sessões antigas em outras saídas; o volume mostrado é o da primeira
                int prio = state == 1 ? 0 : isDefault ? 1 : 2;
                int at = x.Sessions.FindIndex(q => q.Prio > prio);
                x.Sessions.Insert(at < 0 ? x.Sessions.Count : at, new Session { Vol = (ISimpleAudioVolume)s, Meter = (IAudioMeterInformation)s, Prio = prio });
            }
            Release(en); Release(mgr);
        }

        // Saída escolhida para um app ("" = segue a saída padrão do Windows), igual à tela do Windows
        static void SetRoute(App x, string deviceId)
        {
            IntPtr h = IntPtr.Zero;
            if (deviceId != "") { var full = MMDEV + deviceId + RENDER_IFACE; WindowsCreateString(full, full.Length, out h); }
            foreach (var pid in x.Pids)
                for (int role = 0; role < 2; role++) routing.SetPersistedDefaultAudioEndpoint(pid, eRender, role, h); // console e multimídia
            if (h != IntPtr.Zero) WindowsDeleteString(h);
        }

        static string GetRoute(int pid)
        {
            if (routing == null) return "";
            IntPtr h;
            if (routing.GetPersistedDefaultAudioEndpoint(pid, eRender, 1, out h) != 0 || h == IntPtr.Zero) return "";
            int len;
            var full = Marshal.PtrToStringUni(WindowsGetStringRawBuffer(h, out len), len);
            WindowsDeleteString(h);
            // "\?\SWD#MMDEVAPI#{0.0.0.00000000}.{guid}#{...}" -> "{0.0.0.00000000}.{guid}"
            int a = full.IndexOf("MMDEVAPI#", StringComparison.OrdinalIgnoreCase);
            if (a < 0) return "";
            a += 9;
            int b = full.IndexOf('#', a);
            return b > a ? full.Substring(a, b - a) : full.Substring(a);
        }

        // Nome bonito do app (descrição do .exe, ex. "Google Chrome") e a chave que junta as sessões do mesmo programa
        static string[] ProcInfo(int pid)
        {
            string[] info;
            if (procCache.TryGetValue(pid, out info)) return info;
            var h = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
            if (h == IntPtr.Zero) return null;
            var sb = new StringBuilder(1024); int size = sb.Capacity;
            string exe = QueryFullProcessImageName(h, 0, sb, ref size) ? sb.ToString() : null;
            CloseHandle(h);
            if (exe == null) return null;
            string name = null;
            try { name = FileVersionInfo.GetVersionInfo(exe).FileDescription; } catch { }
            if (string.IsNullOrWhiteSpace(name)) name = Path.GetFileNameWithoutExtension(exe);
            info = new[] { Path.GetFileName(exe).ToLowerInvariant(), name.Trim(), exe };
            procCache[pid] = info;
            return info;
        }

        static void SendLevels()
        {
            var sb = new StringBuilder("{\"t\":\"lv\",\"d\":{");
            float p; bool first = true;
            foreach (var d in devices) { if (d.Meter.GetPeakValue(out p) != 0) p = 0; if (!first) sb.Append(','); first = false; sb.Append(Str(d.Id)).Append(':').Append(Num(p)); }
            sb.Append("},\"a\":{"); first = true;
            foreach (var x in apps.Values)
            {
                float max = 0;
                foreach (var s in x.Sessions) if (s.Meter.GetPeakValue(out p) == 0 && p > max) max = p;
                if (!first) sb.Append(','); first = false;
                sb.Append(Str(x.Key)).Append(':').Append(Num(max));
            }
            sb.Append("}}");
            Send(sb.ToString());
        }

        static string GetString(IPropertyStore store, PropertyKey key)
        {
            PropVariant v;
            if (store.GetValue(ref key, out v) != 0) return "";
            string s = v.vt == 31 ? Marshal.PtrToStringUni(v.p) : "";
            PropVariantClear(ref v);
            return s ?? "";
        }

        static int GetUInt(IPropertyStore store, PropertyKey key)
        {
            PropVariant v;
            if (store.GetValue(ref key, out v) != 0) return 0;
            int n = v.vt == 19 ? (int)(v.p.ToInt64() & 0xffffffff) : 0;
            PropVariantClear(ref v);
            return n;
        }

        static void Release(object o) { if (o != null && Marshal.IsComObject(o)) { try { Marshal.ReleaseComObject(o); } catch { } } }
        static string Num(float v) { return Math.Round(v, 3).ToString(CultureInfo.InvariantCulture); }
        internal static void Send(string s) { lock (output) output.WriteLine(s); }

        internal static string Str(string s)
        {
            if (s == null) return "\"\"";
            var sb = new StringBuilder("\"");
            foreach (var c in s)
            {
                if (c == '"') sb.Append("\\\"");
                else if (c == '\\') sb.Append("\\\\");
                else if (c < 32) sb.Append("\\u").Append(((int)c).ToString("x4"));
                else sb.Append(c);
            }
            return sb.Append('"').ToString();
        }
    }
}
