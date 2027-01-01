// ═══════════════════════════════════════════════════════════
// VSD Paddock — SimHub Lap Data Logger (Obiettivo 3: Analisi di Passo)
// ═══════════════════════════════════════════════════════════
// Plugin SimHub minimale, scritto su misura invece di riusare
// github.com/snipem/simhub-data-logger — quel progetto non ha nessun
// file LICENSE nel repo (default "tutti i diritti riservati": non
// redistribuibile ai piloti senza permesso dell'autore), ha 0
// stella/singolo maintainer, e logga OGNI proprietà StatusDataBase
// invece dello schema fisso che serve a noi. Vedi la ricerca completa
// nel thread/PR che accompagna questo file per i dettagli.
//
// Cosa fa: una riga CSV per ogni giro completato, con lo schema fisso
// concordato — NON telemetria a tick, NON un flusso realtime (quello è
// per un'altra fase, vedi ADR-LMU-Integration.md).
//
// Compilato e testato dal vivo su LMU il 01/09/2026 (build SDK-style via
// `dotnet build`, vedi VsdLapDataLogger.csproj e README.md in questa
// cartella). Scritto originariamente in un sandbox Linux senza SimHub —
// da qui l'uso di GetPropertyValue(string) invece di campi tipizzati,
// vedi sotto.
//
// Perché GetPropertyValue(string) invece di data.NewData.XxxYyy
// tipizzato: non avevo modo di verificare qui i nomi esatti dei
// campi sulla classe GameData/NewData del PluginSdk reale (nessun
// SimHub installato in questo ambiente). L'accesso per stringa è
// documentato e usato di routine dagli utenti SimHub (stessa logica
// di $prop() nei formula JS/NCalc — vedi wiki "Javascript Formula
// Engine") ed è più tollerante: se un nome è sbagliato la property
// torna null invece di rompere la compilazione, e la lista di
// PropertyNames sotto è l'UNICO punto da correggere se il debug in
// SimHub mostra path diversi da quelli qui sotto.
//
// Aggiornamento 02/09/2026 — temperature (track_temp_c/air_temp_c erano
// vuote nel test reale del 01/09): la property NeoRed-prefixed era una
// scommessa debole (dedotta solo dal nome del DLL, mai verificata dal
// vivo). Ricerca incrociata (forum SimHub ufficiale + progetti plugin
// terzi pubblici) conferma che RoadTemperature/AirTemperature sono
// proprietà CORE generiche di SimHub — "DataCorePlugin.GameData.NewData.X",
// stesso identico prefisso già confermato per Fuel/Flag_Yellow/
// CompletedLaps nel test reale — non specifiche del plugin NeoRed.
// Quindi ora si prova PRIMA la property core (alta confidenza) e solo
// come fallback quella NeoRed (bassa confidenza, mai confermata): se
// la core esiste per LMU come per gli altri sim supportati, funziona
// al primo test senza bisogno di verifica manuale nell'editor formule.
//
// DriverName resta il punto più debole: la property core è confermata
// VUOTA per LMU dal test reale (limite noto SimHub, non solo LMU). Il
// fallback NeoRed "TeamInfos.Driver" resta un'ipotesi non verificata —
// se il CSV mostra ancora "" dopo il prossimo test, va controllato a
// mano nell'editor formule di SimHub (drag&drop della property per
// vedere la stringa $prop(...) esatta).
//
// Aggiornamento 13/09/2026 — settori + velocità (spunto: la sezione
// "Statistiche" nativa di SimHub mostra S1/S2/S3 e velocità min/max/media
// per giro; niente API per leggere quello storico da fuori, ma le stesse
// proprietà LIVE che lo alimentano sono lette qui). Path CONFERMATI dal
// vivo interrogando l'endpoint di debug locale di SimHub
// (http://localhost:8888/api/GetGameData, GameName="LMU", 13/09/2026),
// non dedotti: Sector1LastLapTime si è visto popolarsi correttamente
// subito dopo il primo settore di un giro reale. Tutte e 4 sono property
// CORE (stesso prefisso DataCorePlugin.GameData.NewData.* di Fuel/
// CompletedLaps), non NeoRed — stessa alta confidenza.
// SpeedKmh non ha un equivalente "min/max/avg per giro" nativo: lo
// calcoliamo noi accumulando ad ogni tick (stesso pattern OR-accumulation
// già usato per in_pits/yellow_flag), reset ad ogni giro completato.
//
// Aggiornamento 20/10/2026 — multi-sim + best lap automatici (v2.0.0):
// il sim non è più fisso "LMU" ma letto da GameData.GameName (ACE, LMU,
// ACC, iRacing). Nomi proprietà pista/auto/validità giro VERIFICATI sul
// metadata reale di GameReaderCommon.dll (StatusDataBase: TrackId,
// TrackIdWithConfig, TrackName, TrackConfig, CarModel, CarId,
// SessionTypeName, IsLapValid, LapInvalidated, IsInPit, IsInPitLane).
// I giri validi vengono inviati al Paddock da LapUploader.cs (device token
// in Documenti\VSD Paddock\config.json). Il CSV resta identico.
// ═══════════════════════════════════════════════════════════

using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using GameReaderCommon; // GameData — confermato leggendo User.PluginSdkDemo.csproj reale (referenzia GameReaderCommon.dll)
using SimHub.Plugins; // dal template User.PluginSdkDemo — vedi README

namespace VsdLapDataLogger
{
    /// <summary>
    /// Path SimHub (formato "Plugin.Oggetto.Campo") delle proprietà lette.
    /// Unico punto da correggere se in SimHub risultano nomi diversi.
    /// </summary>
    internal static class PropertyNames
    {
        // Prefisso plugin NeoRed LMU Data — dedotto dal nome del DLL
        // (NeoRed.lmuDataPlugin.dll), NON confermato dal vivo. Verificare
        // con click destro/copia su una property in SimHub e correggere
        // qui se il path pieno differisce (unico punto da toccare).
        public const string NeoRedPrefix = "NeoRed.lmuDataPlugin.";

        // ── Temperature: provate PRIMA come property core SimHub (alta
        //    confidenza, stesso prefisso già confermato per Fuel/
        //    Flag_Yellow/CompletedLaps), poi come fallback NeoRed (bassa
        //    confidenza, mai confermata dal vivo) — vedi ReadDoubleWithFallback.
        public const string RoadTemperatureCore = "DataCorePlugin.GameData.NewData.RoadTemperature"; // °C
        public const string AirTemperatureCore = "DataCorePlugin.GameData.NewData.AirTemperature";   // °C
        public const string RoadTemperatureNeoRed = NeoRedPrefix + "Weather.Track.Temp";          // fallback, NON confermato
        public const string AirTemperatureNeoRed = NeoRedPrefix + "Weather.Current.AmbientTemp";  // fallback, NON confermato

        public const string IsInPit = NeoRedPrefix + "GameInfos.PitState";                  // sezione Game Infos — tipo esatto (bool/enum/stringa) da verificare, ReadBool gestisce entrambi

        // ── NeoRed non le espone (verificato: sezione Energy = solo consumo/stima,
        //    "flag" = solo FlagRules di sessione) → restano su property core SimHub ──
        public const string Fuel = "DataCorePlugin.GameData.NewData.Fuel";                 // litri — CONFERMATO dal test reale (calo sensato giro dopo giro)

        // Flag_Yellow: nome property confermato corretto (esiste davvero in SimHub,
        // vedi forum ufficiale). MA per LMU è un limite noto e documentato, non un
        // bug nostro: la property segnala "bandiera gialla in QUALSIASI punto del
        // circuito", non solo nel settore del pilota — a differenza di iRacing/ACC
        // che la localizzano. Quindi durante una sessione con traffico/incidenti
        // (anche IA) può restare vera per giri interi senza che sia un errore di
        // lettura. Fonte: simhubdash.com/community-2/simhub-support/
        // yellow-flags-local-sector-only-in-lmu/ — la fix "vera" richiederebbe
        // leggere GameRawData.Data.mSectorFlag01/02/03 per settore, molto più
        // complesso di quanto serva qui: per ora "giro pulito" in Analisi di Passo
        // filtra semplicemente su questo valore, sapendo che può essere
        // sovra-inclusivo (troppi giri esclusi) più che sotto-inclusivo.
        public const string FlagYellow = "DataCorePlugin.GameData.NewData.Flag_Yellow";

        // DriverName: la property generica "DataCorePlugin.GameData.NewData.DriverName"
        // testata dal vivo il 01/09/2026 è risultata sempre vuota (limite noto SimHub
        // per molti giochi, non solo LMU). Nel browser proprietà NeoRed la sezione
        // "Team Infos" espone "Driver" — path dedotto per lo stesso pattern già
        // confermato per Weather (nome sezione senza spazi + nome proprietà). NON
        // ancora verificato dal vivo con un valore reale: se torna ancora vuoto,
        // il path pieno differisce e va corretto qui.
        public const string DriverName = NeoRedPrefix + "TeamInfos.Driver";

        // ── Confermate dal test reale del 01/09/2026 (valori sensati nel CSV) ──
        public const string CompletedLaps = "DataCorePlugin.GameData.NewData.CompletedLaps"; // int
        public const string LastLapTime = "DataCorePlugin.GameData.NewData.LastLapTime";   // TimeSpan

        // ── Confermate dal test reale del 13/09/2026 via /api/GetGameData ──
        // (S1 osservato popolarsi correttamente dopo il primo settore di un giro
        // vero; core property, stesso prefisso di Fuel/CompletedLaps sopra).
        public const string Sector1LastLapTime = "DataCorePlugin.GameData.NewData.Sector1LastLapTime"; // TimeSpan
        public const string Sector2LastLapTime = "DataCorePlugin.GameData.NewData.Sector2LastLapTime"; // TimeSpan
        public const string Sector3LastLapTime = "DataCorePlugin.GameData.NewData.Sector3LastLapTime"; // TimeSpan
        public const string SpeedKmh = "DataCorePlugin.GameData.NewData.SpeedKmh"; // double, km/h

        // "sim" NON viene più letto da una property SimHub (nessun risultato utile
        // cercando "game"/"name" nel browser proprietà, vedi verifica dal vivo del
        // 01/09/2026) — questo plugin è scritto solo per LMU (usa proprietà
        // specifiche NeoRed), quindi il valore è fisso. Un punto di rottura in meno.
        public const string GameNameFixed = "LMU";

        // ── Core SimHub, verificate sul metadata di GameReaderCommon.dll (20/10/2026) ──
        private const string Core = "DataCorePlugin.GameData.NewData.";
        public const string TrackId = Core + "TrackId";
        public const string TrackIdWithConfig = Core + "TrackIdWithConfig";
        public const string TrackName = Core + "TrackName";
        public const string TrackConfig = Core + "TrackConfig";
        public const string CarModel = Core + "CarModel";
        public const string CarId = Core + "CarId";
        public const string SessionTypeName = Core + "SessionTypeName";
        public const string IsLapValid = Core + "IsLapValid";
        public const string LapInvalidated = Core + "LapInvalidated";
        public const string IsInPitCore = Core + "IsInPit";
        public const string IsInPitLane = Core + "IsInPitLane";
    }

    internal static class SimNames
    {
        // GameData.GameName → codice sim del Paddock (best_laps.sim)
        public static string FromGameName(string gameName)
        {
            var g = (gameName ?? "").ToLowerInvariant().Replace(" ", "").Replace("_", "");
            if (g.Contains("evo") && g.Contains("assetto")) return "ACE";
            if (g.Contains("acevo")) return "ACE";
            if (g.Contains("lmu") || g.Contains("lemans")) return "LMU";
            if (g.Contains("competizione") || g == "acc") return "ACC";
            if (g.Contains("iracing")) return "IRC";
            return string.IsNullOrEmpty(gameName) ? PropertyNames.GameNameFixed : gameName;
        }
    }

    // Senza questi tre attributi SimHub mostra in "Aggiungi/rimuovi funzionalità"
    // le chiavi di traduzione grezze invece di un nome leggibile (visto dal vivo:
    // "PluginNameVsdLapDataLoggerPlugin" / "PluginDescription_VsdLapDataLoggerPlugin")
    // — stesso pattern usato da qualsiasi plugin community, es. TruckSimulatorPlugin.
    [PluginName("VSD Lap Data Logger")]
    [PluginDescription("CSV per giro per l'Analisi di Passo + invio automatico dei best lap a VSD Paddock (ACE, LMU, ACC, iRacing).")]
    [PluginAuthor("VSD Paddock")]
    public class VsdLapDataLoggerPlugin : IPlugin, IDataPlugin
    {
        public PluginManager PluginManager { get; set; }

        private StreamWriter _writer;
        private string _sessionId;
        private int? _lastCompletedLaps;
        private bool _lapInPitsAccum;
        private bool _lapYellowAccum;
        private double? _speedMinAccum;
        private double? _speedMaxAccum;
        private double _speedSumAccum;
        private int _speedSampleCount;

        // 20/10/2026 — invio automatico best lap
        private LapUploader _uploader;
        private string _sim = PropertyNames.GameNameFixed;
        private bool _lapInvalidAccum;
        private bool _sawLapValidTrue;
        private readonly Dictionary<string, double> _sessionBest = new Dictionary<string, double>();

        // 01/01/2027 — sessione completa per il registro allenamenti del Paddock
        private sealed class SessLap { public double Ms; public double? S1, S2, S3; public bool Valid, Pit; }
        private readonly List<SessLap> _sessLaps = new List<SessLap>();
        private string _sessKey, _sessSim, _sessTrack, _sessTrackAlt, _sessTrackName, _sessCar, _sessCarAlt, _sessType;
        private DateTime _sessStartUtc, _lastLapUtc;

        // ─── Lifecycle ───

        public void Init(PluginManager pluginManager)
        {
            _sessionId = "LAP-" + DateTime.UtcNow.ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture);
            _lastCompletedLaps = null;
            _lapInPitsAccum = false;
            _lapYellowAccum = false;

            var folder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
                "VSD Paddock", "LapData");
            Directory.CreateDirectory(folder);

            _speedMinAccum = null;
            _speedMaxAccum = null;
            _speedSumAccum = 0;
            _speedSampleCount = 0;

            try
            {
                _uploader = new LapUploader(Path.GetDirectoryName(folder));
                _uploader.FlushPendingInBackground();
            }
            catch
            {
                _uploader = null; // l'invio è opzionale: il CSV deve funzionare comunque
            }

            var path = Path.Combine(folder, _sessionId + ".csv");
            _writer = new StreamWriter(path, append: false) { AutoFlush = true };
            _writer.WriteLine("session_id,driver_name,sim,lap_number,lap_time_ms,sector1_ms,sector2_ms,sector3_ms,speed_min_kmh,speed_max_kmh,speed_avg_kmh,in_pits,yellow_flag,track_temp_c,air_temp_c,fuel_l,timestamp_iso");
        }

        public void End(PluginManager pluginManager)
        {
            try { FlushSession(true); } catch { }
            _writer?.Flush();
            _writer?.Dispose();
            _writer = null;
            _uploader?.Dispose();
            _uploader = null;
        }

        // ─── Tick — chiamato ad ogni aggiornamento dati SimHub ───
        // Nessuna scrittura per-tick: accumula solo in_pits/yellow_flag
        // (stesso pattern OR-accumulation di companion/fuel_bridge.py —
        // un valore booleano può essere vero solo per un istante tra un
        // poll e l'altro, quindi si accumula con OR invece di leggere lo
        // stato solo al momento del giro completato) e scrive UNA riga
        // quando CompletedLaps incrementa.

        public void DataUpdate(PluginManager pluginManager, ref GameData data)
        {
            // Sessione ferma da 10 minuti (o gioco chiuso): si invia quello che c'è.
            if (_sessLaps.Count > 0 && (DateTime.UtcNow - _lastLapUtc).TotalMinutes >= 10)
            {
                try { FlushSession(false); } catch { }
            }
            if (data == null || !data.GameRunning || _writer == null) return;

            _sim = SimNames.FromGameName(data.GameName);

            _lapInPitsAccum |= ReadBool(pluginManager, PropertyNames.IsInPit)
                            || ReadBool(pluginManager, PropertyNames.IsInPitCore)
                            || ReadBool(pluginManager, PropertyNames.IsInPitLane);
            _lapYellowAccum |= ReadBool(pluginManager, PropertyNames.FlagYellow);

            // Validità giro: LapInvalidated=true è affidabile ovunque; IsLapValid
            // viene considerato solo se il gioco lo ha mai riportato true (alcuni
            // reader lo lasciano sempre false → senza questa guardia nessun giro
            // verrebbe mai inviato).
            object validRaw = null;
            try { validRaw = pluginManager.GetPropertyValue(PropertyNames.IsLapValid); } catch { }
            if (validRaw is bool v)
            {
                if (v) _sawLapValidTrue = true;
                else if (_sawLapValidTrue) _lapInvalidAccum = true;
            }
            if (ReadBool(pluginManager, PropertyNames.LapInvalidated)) _lapInvalidAccum = true;

            var speed = ReadDouble(pluginManager, PropertyNames.SpeedKmh);
            if (speed != null)
            {
                _speedMinAccum = _speedMinAccum == null ? speed.Value : Math.Min(_speedMinAccum.Value, speed.Value);
                _speedMaxAccum = _speedMaxAccum == null ? speed.Value : Math.Max(_speedMaxAccum.Value, speed.Value);
                _speedSumAccum += speed.Value;
                _speedSampleCount++;
            }

            var completedLapsRaw = ReadDouble(pluginManager, PropertyNames.CompletedLaps);
            if (completedLapsRaw == null) return;
            var completedLaps = (int)completedLapsRaw.Value;

            if (_lastCompletedLaps == null)
            {
                _lastCompletedLaps = completedLaps;
                return;
            }

            if (completedLaps <= _lastCompletedLaps.Value) return;

            // Giro appena completato. lap_time_ms=0/null capita in due casi noti
            // e NON è un giro vero da loggare: (1) il "giro 1" fittizio subito
            // dopo l'uscita ai box a inizio sessione (LastLapTime non ancora
            // popolato), (2) un "giro fantasma" quando si rientra ai box/si
            // esce dalla sessione (CompletedLaps scatta ma nessun tempo valido
            // è stato segnato — osservato nel test reale del 01/09: riga con
            // fuel_l in AUMENTO, cioè rifornimento ai box, 10s dopo l'ultimo
            // giro vero). In entrambi i casi saltiamo la scrittura invece di
            // loggare uno zero e delegare il filtro al frontend — il numero
            // di giro può avere "buchi" nella sequenza, riflette la realtà.
            var lapTimeMs = ReadLapTimeMs(pluginManager);
            if (lapTimeMs != null && lapTimeMs.Value > 0)
            {
                WriteLapRow(pluginManager, completedLaps, lapTimeMs.Value);
            }

            _lastCompletedLaps = completedLaps;
            _lapInPitsAccum = false;
            _lapYellowAccum = false;
            _lapInvalidAccum = false;
            _speedMinAccum = null;
            _speedMaxAccum = null;
            _speedSumAccum = 0;
            _speedSampleCount = 0;
        }

        private void WriteLapRow(PluginManager pluginManager, int lapNumber, double lapTimeMs)
        {
            var driverName = ReadString(pluginManager, PropertyNames.DriverName);
            var sim = _sim;
            var trackTemp = ReadDoubleWithFallback(pluginManager, PropertyNames.RoadTemperatureCore, PropertyNames.RoadTemperatureNeoRed);
            var airTemp = ReadDoubleWithFallback(pluginManager, PropertyNames.AirTemperatureCore, PropertyNames.AirTemperatureNeoRed);
            var fuel = ReadDouble(pluginManager, PropertyNames.Fuel);

            // Settori dell'ultimo giro completato (letti nello stesso istante di
            // LastLapTime — al momento in cui CompletedLaps scatta, il giro
            // appena chiuso ha già attraversato tutti e 3 i settori).
            var sector1Ms = ReadTimeMs(pluginManager, PropertyNames.Sector1LastLapTime);
            var sector2Ms = ReadTimeMs(pluginManager, PropertyNames.Sector2LastLapTime);
            var sector3Ms = ReadTimeMs(pluginManager, PropertyNames.Sector3LastLapTime);

            // Velocità min/max/media accumulate durante il giro appena chiuso
            // (vedi accumulo in DataUpdate) — null/vuoto se per qualche motivo
            // non abbiamo mai ricevuto un campione valido durante il giro.
            var speedMin = _speedMinAccum;
            var speedMax = _speedMaxAccum;
            var speedAvg = _speedSampleCount > 0 ? (double?)(_speedSumAccum / _speedSampleCount) : null;

            var line = string.Join(",",
                Csv(_sessionId),
                Csv(driverName),
                Csv(sim),
                lapNumber.ToString(CultureInfo.InvariantCulture),
                lapTimeMs.ToString(CultureInfo.InvariantCulture),
                sector1Ms?.ToString(CultureInfo.InvariantCulture) ?? "",
                sector2Ms?.ToString(CultureInfo.InvariantCulture) ?? "",
                sector3Ms?.ToString(CultureInfo.InvariantCulture) ?? "",
                speedMin?.ToString(CultureInfo.InvariantCulture) ?? "",
                speedMax?.ToString(CultureInfo.InvariantCulture) ?? "",
                speedAvg?.ToString(CultureInfo.InvariantCulture) ?? "",
                _lapInPitsAccum ? "TRUE" : "FALSE",
                _lapYellowAccum ? "TRUE" : "FALSE",
                trackTemp?.ToString(CultureInfo.InvariantCulture) ?? "",
                airTemp?.ToString(CultureInfo.InvariantCulture) ?? "",
                fuel?.ToString(CultureInfo.InvariantCulture) ?? "",
                DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture)
            );

            _writer.WriteLine(line);

            TrySubmit(pluginManager, lapTimeMs, sector1Ms, sector2Ms, sector3Ms, airTemp, trackTemp);
            try { AddSessionLap(pluginManager, lapTimeMs, sector1Ms, sector2Ms, sector3Ms); } catch { }
        }

        // ─── Sessione completa (01/01/2027) ───
        // Ogni giro (anche non valido, marcato) entra nella sessione corrente;
        // cambio di pista/auto/tipo sessione, 10 minuti di pausa o chiusura di
        // SimHub la inviano al Paddock, che la salva nel registro allenamenti.
        // Settori: quelli forniti dal gioco; se mancano restano vuoti.
        private void AddSessionLap(PluginManager pm, double lapTimeMs, double? s1, double? s2, double? s3)
        {
            if (_uploader == null || !_uploader.IsConfigured || !_uploader.AutoSessions) return;
            var trackId = ReadString(pm, PropertyNames.TrackId);
            var carModel = ReadString(pm, PropertyNames.CarModel);
            var carId = ReadString(pm, PropertyNames.CarId);
            var car = string.IsNullOrWhiteSpace(carModel) ? carId : carModel;
            var sessionType = ReadString(pm, PropertyNames.SessionTypeName);
            if (string.IsNullOrWhiteSpace(trackId)) return;

            var key = _sim + "|" + trackId + "|" + car + "|" + sessionType;
            if (_sessKey != null && key != _sessKey) FlushSession(false);
            if (_sessLaps.Count == 0)
            {
                _sessKey = key;
                _sessSim = _sim;
                _sessTrack = trackId;
                _sessTrackAlt = NullIfEmpty(ReadString(pm, PropertyNames.TrackIdWithConfig));
                _sessTrackName = NullIfEmpty((ReadString(pm, PropertyNames.TrackName) + " " + ReadString(pm, PropertyNames.TrackConfig)).Trim());
                _sessCar = NullIfEmpty(car);
                _sessCarAlt = string.IsNullOrWhiteSpace(carModel) ? null : NullIfEmpty(carId);
                _sessType = NullIfEmpty(sessionType);
                _sessStartUtc = DateTime.UtcNow;
            }
            _sessLaps.Add(new SessLap
            {
                Ms = lapTimeMs, S1 = s1, S2 = s2, S3 = s3,
                Valid = !_lapInvalidAccum, Pit = _lapInPitsAccum,
            });
            _lastLapUtc = DateTime.UtcNow;
        }

        private void FlushSession(bool sync)
        {
            if (_sessLaps.Count == 0) return;
            var laps = new List<SessLap>(_sessLaps);
            _sessLaps.Clear();
            var key = _sessKey;
            _sessKey = null;
            if (_uploader == null) return;
            var valid = 0;
            foreach (var l in laps) if (l.Valid && !l.Pit) valid++;
            if (valid < 3) return; // troppo poco per dire qualcosa

            var sb = new System.Text.StringBuilder();
            sb.Append('{');
            LapSubmission.Prop(sb, "kind", "session"); sb.Append(',');
            LapSubmission.Prop(sb, "session_key", _sessionId + "|" + key + "|" + _sessStartUtc.ToString("HHmmss", CultureInfo.InvariantCulture)); sb.Append(',');
            LapSubmission.Prop(sb, "sim", _sessSim); sb.Append(',');
            LapSubmission.Prop(sb, "track", _sessTrack); sb.Append(',');
            LapSubmission.Prop(sb, "track_alt", _sessTrackAlt); sb.Append(',');
            LapSubmission.Prop(sb, "track_name", _sessTrackName); sb.Append(',');
            LapSubmission.Prop(sb, "car", _sessCar); sb.Append(',');
            LapSubmission.Prop(sb, "car_alt", _sessCarAlt); sb.Append(',');
            LapSubmission.Prop(sb, "session_type", _sessType); sb.Append(',');
            LapSubmission.Prop(sb, "date", _sessStartUtc.ToLocalTime().ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)); sb.Append(',');
            LapSubmission.Prop(sb, "plugin_version", LapUploader.PluginVersion); sb.Append(',');
            sb.Append("\"laps\":[");
            for (var i = 0; i < laps.Count; i++)
            {
                var l = laps[i];
                if (i > 0) sb.Append(',');
                sb.Append('{');
                LapSubmission.Num(sb, "ms", l.Ms); sb.Append(',');
                LapSubmission.Num(sb, "s1", l.S1); sb.Append(',');
                LapSubmission.Num(sb, "s2", l.S2); sb.Append(',');
                LapSubmission.Num(sb, "s3", l.S3); sb.Append(',');
                sb.Append("\"valid\":").Append(l.Valid ? "true" : "false").Append(',');
                sb.Append("\"pit\":").Append(l.Pit ? "true" : "false");
                sb.Append('}');
            }
            sb.Append("]}");
            _uploader.SubmitSession(sb.ToString(), sync);
        }

        // Invia il giro solo se: plugin configurato, giro pulito (no box, non
        // invalidato) e migliore del best di sessione su (pista, auto) — il
        // server confronta poi con il personale storico del pilota.
        private void TrySubmit(PluginManager pm, double lapTimeMs, double? s1, double? s2, double? s3, double? air, double? track)
        {
            if (_uploader == null || !_uploader.IsConfigured) return;
            if (_lapInPitsAccum || _lapInvalidAccum) return;

            var trackId = ReadString(pm, PropertyNames.TrackId);
            var carModel = ReadString(pm, PropertyNames.CarModel);
            var carId = ReadString(pm, PropertyNames.CarId);
            if (string.IsNullOrWhiteSpace(trackId) || (string.IsNullOrWhiteSpace(carModel) && string.IsNullOrWhiteSpace(carId))) return;

            var key = _sim + "|" + trackId + "|" + (string.IsNullOrWhiteSpace(carModel) ? carId : carModel);
            if (_sessionBest.TryGetValue(key, out var best) && lapTimeMs >= best) return;
            _sessionBest[key] = lapTimeMs;

            var trackName = ReadString(pm, PropertyNames.TrackName);
            var trackConfig = ReadString(pm, PropertyNames.TrackConfig);
            _uploader.Submit(new LapSubmission
            {
                Sim = _sim,
                Track = trackId,
                TrackAlt = NullIfEmpty(ReadString(pm, PropertyNames.TrackIdWithConfig)),
                TrackName = NullIfEmpty((trackName + " " + trackConfig).Trim()),
                Car = string.IsNullOrWhiteSpace(carModel) ? carId : carModel,
                CarAlt = string.IsNullOrWhiteSpace(carModel) ? null : NullIfEmpty(carId),
                SessionType = NullIfEmpty(ReadString(pm, PropertyNames.SessionTypeName)),
                LapTimeMs = lapTimeMs,
                Sector1Ms = s1, Sector2Ms = s2, Sector3Ms = s3,
                AirTempC = air, TrackTempC = track,
            });
        }

        private static string NullIfEmpty(string s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

        // ─── Helpers lettura proprietà (tolleranti: null se assente/tipo diverso) ───

        private static double? ReadDouble(PluginManager pm, string propertyName)
        {
            try
            {
                var raw = pm.GetPropertyValue(propertyName);
                if (raw == null) return null;
                return Convert.ToDouble(raw, CultureInfo.InvariantCulture);
            }
            catch
            {
                return null;
            }
        }

        // Prova prima "primary" (alta confidenza), poi "fallback" solo se
        // primary torna null — MAI se primary torna un numero valido ma
        // "sospetto" (es. 0): un 0°C reale è plausibile in alcune condizioni
        // meteo, quindi non lo trattiamo come "assente".
        private static double? ReadDoubleWithFallback(PluginManager pm, string primary, string fallback)
        {
            var value = ReadDouble(pm, primary);
            return value ?? ReadDouble(pm, fallback);
        }

        // Tollerante anche a PitState come stringa/enum (es. "None"/"Pit"),
        // non solo bool — il tipo esatto restituito da NeoRed per PitState
        // non è confermato, quindi copriamo tutti i casi plausibili.
        private static bool ReadBool(PluginManager pm, string propertyName)
        {
            try
            {
                var raw = pm.GetPropertyValue(propertyName);
                if (raw == null) return false;
                if (raw is bool b) return b;
                if (raw is string s)
                {
                    if (string.IsNullOrEmpty(s)) return false;
                    var normalized = s.Trim().ToLowerInvariant();
                    return normalized != "none" && normalized != "false" && normalized != "0" && normalized != "no";
                }
                return Convert.ToDouble(raw, CultureInfo.InvariantCulture) != 0;
            }
            catch
            {
                return false;
            }
        }

        private static string ReadString(PluginManager pm, string propertyName)
        {
            try
            {
                var raw = pm.GetPropertyValue(propertyName);
                return raw?.ToString() ?? "";
            }
            catch
            {
                return "";
            }
        }

        // LastLapTime (e i tre Sector*LastLapTime, stesso tipo lato SimHub)
        // sono tipicamente un TimeSpan — proviamo prima il cast diretto, poi
        // il fallback a double (millisecondi o secondi, dipende dal game
        // reader: verificare in 0.3).
        private static double? ReadLapTimeMs(PluginManager pm)
        {
            return ReadTimeMs(pm, PropertyNames.LastLapTime);
        }

        private static double? ReadTimeMs(PluginManager pm, string propertyName)
        {
            try
            {
                var raw = pm.GetPropertyValue(propertyName);
                if (raw == null) return null;
                if (raw is TimeSpan ts) return ts.TotalMilliseconds;
                return Convert.ToDouble(raw, CultureInfo.InvariantCulture);
            }
            catch
            {
                return null;
            }
        }

        private static string Csv(string value)
        {
            if (string.IsNullOrEmpty(value)) return "";
            if (value.IndexOfAny(new[] { ',', '"', '\n' }) < 0) return value;
            return "\"" + value.Replace("\"", "\"\"") + "\"";
        }
    }
}
