// DH Som — criado por Dhionathan Ribeiro. © 2026 Dhionathan Ribeiro. Gratuito e de código aberto; PROIBIDA A VENDA (veja LICENSE).
// Feito para ajudar as pessoas a ter uma internet e um computador melhores. O autor não autoriza a venda em nenhum momento.
// O que está tocando agora (Spotify, YouTube no Chrome, ...), lido dos controles de mídia do Windows.
// Manda {"t":"media",...} quando muda e {"t":"art",...} com a capa em base64 quando troca a música.
//   media play|next|prev     tocar/pausar, próxima, anterior
//   seek <segundos>          pular para um ponto da música
using System;
using System.Collections.Concurrent;
using System.Text;
using System.Threading;
using Windows.Foundation;
using Windows.Media.Control;
using Windows.Storage.Streams;

namespace DhSom
{
    static class Media
    {
        static readonly ConcurrentQueue<string[]> commands = new ConcurrentQueue<string[]>();
        static GlobalSystemMediaTransportControlsSessionManager manager;
        static string lastInfo = "", lastArtKey = null;

        public static void Command(string[] a) { commands.Enqueue(a); }

        public static void Start()
        {
            new Thread(Loop) { IsBackground = true }.Start();
        }

        static T Wait<T>(IAsyncOperation<T> op)
        {
            var until = DateTime.UtcNow.AddSeconds(3);
            while (op.Status == AsyncStatus.Started && DateTime.UtcNow < until) Thread.Sleep(5);
            return op.Status == AsyncStatus.Completed ? op.GetResults() : default(T);
        }

        static void Loop()
        {
            try { manager = Wait(GlobalSystemMediaTransportControlsSessionManager.RequestAsync()); } catch { }
            if (manager == null) { Program.Send("{\"t\":\"media\",\"none\":true}"); return; }
            int tick = 0;
            while (true)
            {
                try
                {
                    var session = manager.GetCurrentSession();
                    string[] cmd;
                    bool acted = false;
                    while (commands.TryDequeue(out cmd)) { if (session != null) { Act(session, cmd); acted = true; } }
                    if (acted) { Thread.Sleep(250); tick = 0; }
                    if (tick % 2 == 0) Read(session);
                }
                catch { }
                tick++;
                Thread.Sleep(200);
            }
        }

        static void Act(GlobalSystemMediaTransportControlsSession s, string[] a)
        {
            if (a[0] == "seek")
            {
                double sec;
                if (double.TryParse(a[1], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out sec))
                    Wait(s.TryChangePlaybackPositionAsync((long)(sec * 10000000)));
                return;
            }
            switch (a[1])
            {
                case "play": Wait(s.TryTogglePlayPauseAsync()); break;
                case "next": Wait(s.TrySkipNextAsync()); break;
                case "prev": Wait(s.TrySkipPreviousAsync()); break;
            }
        }

        static void Read(GlobalSystemMediaTransportControlsSession s)
        {
            if (s == null)
            {
                if (lastInfo != "none") { lastInfo = "none"; lastArtKey = null; Program.Send("{\"t\":\"media\",\"none\":true}"); }
                return;
            }
            var p = Wait(s.TryGetMediaPropertiesAsync());
            if (p == null) return;
            var playback = s.GetPlaybackInfo();
            var tl = s.GetTimelineProperties();
            bool playing = playback.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
            double pos = tl.Position.TotalSeconds, dur = (tl.EndTime - tl.StartTime).TotalSeconds;
            // a posição que o app informa pode estar atrasada: corrige pelo tempo desde a última atualização
            if (playing && tl.LastUpdatedTime.Year > 2000) pos += Math.Max(0, (DateTimeOffset.Now - tl.LastUpdatedTime).TotalSeconds);
            if (dur > 0 && pos > dur) pos = dur;

            var sb = new StringBuilder("{\"t\":\"media\"");
            sb.Append(",\"app\":").Append(Program.Str(s.SourceAppUserModelId))
              .Append(",\"title\":").Append(Program.Str(p.Title))
              .Append(",\"artist\":").Append(Program.Str(p.Artist))
              .Append(",\"album\":").Append(Program.Str(p.AlbumTitle))
              .Append(",\"playing\":").Append(playing ? "true" : "false")
              .Append(",\"canPrev\":").Append(playback.Controls.IsPreviousEnabled ? "true" : "false")
              .Append(",\"canNext\":").Append(playback.Controls.IsNextEnabled ? "true" : "false")
              .Append(",\"canSeek\":").Append(playback.Controls.IsPlaybackPositionEnabled ? "true" : "false");
            var info = sb.ToString();
            sb.Append(",\"pos\":").Append(Math.Round(pos, 1).ToString(System.Globalization.CultureInfo.InvariantCulture))
              .Append(",\"dur\":").Append(Math.Round(dur, 1).ToString(System.Globalization.CultureInfo.InvariantCulture)).Append('}');
            // manda sempre que algo muda e, tocando, a cada 0,4 s para a barra de tempo andar
            if (info != lastInfo || playing) { lastInfo = info; Program.Send(sb.ToString()); }

            var artKey = s.SourceAppUserModelId + "|" + p.Title + "|" + p.Artist;
            if (artKey != lastArtKey)
            {
                lastArtKey = artKey;
                Program.Send("{\"t\":\"art\",\"key\":" + Program.Str(artKey) + ",\"data\":" + Program.Str(Thumb(p.Thumbnail)) + "}");
            }
        }

        static string Thumb(IRandomAccessStreamReference r)
        {
            if (r == null) return "";
            try
            {
                var stream = Wait(r.OpenReadAsync());
                if (stream == null || stream.Size == 0 || stream.Size > 4000000) return "";
                var reader = new DataReader(stream.GetInputStreamAt(0));
                uint n = Wait(reader.LoadAsync((uint)stream.Size));
                var bytes = new byte[n];
                reader.ReadBytes(bytes);
                var type = string.IsNullOrEmpty(stream.ContentType) ? "image/png" : stream.ContentType;
                return "data:" + type + ";base64," + Convert.ToBase64String(bytes);
            }
            catch { return ""; }
        }
    }
}
