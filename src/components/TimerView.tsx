import React from 'react';
import {
  ArrowUpRight,
  Check,
  Flame,
  Infinity as InfinityIcon,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Target,
  Volume2,
  Waves,
} from 'lucide-react';
import {
  AmbientSound,
  FOCUS_TAGS,
  TimerMode,
  TimerSettings,
} from '../types';
import { ComputedStats, formatDurationHuman } from '../utils/storage';
import { splitTimeParts } from '../utils/time';

interface TimerViewProps {
  mode: TimerMode;
  displaySeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  completedInCycle: number;
  sessionSavedMinutes: number;
  settings: TimerSettings;
  stats: ComputedStats;
  task: string;
  tag: string;
  onSelectMode: (mode: TimerMode) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onSkip: () => void;
  onTaskChange: (val: string) => void;
  onTagChange: (val: string) => void;
  onQuickDuration: (mins: number) => void;
  onUpdateSettings: (partial: Partial<TimerSettings>) => void;
  onOpenFullscreen: () => void;
  onOpenStats: () => void;
}

const MODE_LABELS: Record<TimerMode, string> = {
  focus: 'Odaklanma',
  stopwatch: '∞ Sonsuz',
  shortBreak: 'Kısa Mola',
  longBreak: 'Uzun Mola',
};

const PRESET_DURATIONS = [15, 25, 45, 60, 90];

const AMBIENT_OPTIONS: { id: AmbientSound; label: string }[] = [
  { id: 'off', label: 'Sessiz' },
  { id: 'rain', label: 'Yağmur' },
  { id: 'brown', label: 'Derin Ses' },
  { id: 'drone', label: 'Harmonik' },
];

export const TimerView: React.FC<TimerViewProps> = ({
  mode,
  displaySeconds,
  totalSeconds,
  isRunning,
  completedInCycle,
  sessionSavedMinutes,
  settings,
  stats,
  task,
  tag,
  onSelectMode,
  onToggleRun,
  onReset,
  onSkip,
  onTaskChange,
  onTagChange,
  onQuickDuration,
  onUpdateSettings,
  onOpenFullscreen,
  onOpenStats,
}) => {
  const { hours, mins, secs, formatted } = splitTimeParts(displaySeconds);
  const isStopwatch = mode === 'stopwatch';

  // In countdown modes, progress sweeps 0->1 across duration.
  // In Zero-to-Infinity stopwatch mode, progress sweeps a crisp 60s chronograph lap.
  const progress = isStopwatch
    ? (displaySeconds % 60) / 60
    : totalSeconds > 0
      ? (totalSeconds - displaySeconds) / totalSeconds
      : 0;

  const size = 316;
  const center = size / 2;
  const radius = 140;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);
  const ticks = Array.from({ length: 60 }, (_, i) => i);

  const goalPercent =
    settings.dailyGoalMinutes > 0
      ? Math.min(100, Math.round((stats.todayMinutes / settings.dailyGoalMinutes) * 100))
      : 0;

  const phaseSubtitle = isStopwatch
    ? isRunning
      ? 'SIFIRDAN SONSUZA'
      : 'SERBEST AKIŞ'
    : mode === 'focus'
      ? isRunning
        ? 'DERİN ODAK'
        : 'HAZIR'
      : MODE_LABELS[mode].toUpperCase();

  return (
    <div className="timer-layout">
      {/* Main Studio Chronometer Card */}
      <section className={`timer-card ${isRunning ? 'is-running' : ''}`}>
        <div className="mode-switcher" role="tablist" aria-label="Zamanlayıcı Modu">
          {(['focus', 'stopwatch', 'shortBreak', 'longBreak'] as TimerMode[]).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              className={`mode-btn ${mode === m ? 'active' : ''}`}
              onClick={() => onSelectMode(m)}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>

        {/* Precision Watch Dial */}
        <div className="studio-dial-wrapper">
          <svg
            className="studio-dial-svg"
            viewBox={`0 0 ${size} ${size}`}
            aria-hidden="true"
          >
            {ticks.map((i) => {
              const angle = (i / 60) * 2 * Math.PI;
              const isMajor = i % 5 === 0;
              const outer = 154;
              const inner = isMajor ? 147 : 150;
              const x1 = center + Math.cos(angle) * inner;
              const y1 = center + Math.sin(angle) * inner;
              const x2 = center + Math.cos(angle) * outer;
              const y2 = center + Math.sin(angle) * outer;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#ffffff"
                  strokeOpacity={isMajor ? 0.34 : 0.1}
                  strokeWidth={isMajor ? 1.5 : 1}
                  strokeLinecap="round"
                />
              );
            })}

            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth={2.5}
            />

            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke="#ffffff"
              strokeWidth={2.8}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{
                transition:
                  isStopwatch && displaySeconds % 60 === 0
                    ? 'none'
                    : 'stroke-dashoffset 0.45s linear',
                filter: isRunning ? 'drop-shadow(0 0 8px rgba(255,255,255,0.35))' : 'none',
              }}
            />
          </svg>

          <div className="studio-dial-inner">
            <span className="studio-phase-label">{phaseSubtitle}</span>
            <div className={`studio-time ${hours ? 'has-hours' : ''}`}>
              {formatted}
            </div>

            {isStopwatch ? (
              <div className="stopwatch-live-pill">
                <InfinityIcon size={13} />
                <span>
                  {sessionSavedMinutes > 0
                    ? `+${sessionSavedMinutes} dk kaydedildi`
                    : 'Her 1 dk kayda geçer'}
                </span>
              </div>
            ) : (
              <div
                className="studio-cycle-dots"
                title={`Döngü: ${completedInCycle}/${settings.sessionsUntilLongBreak}`}
              >
                {Array.from({ length: settings.sessionsUntilLongBreak }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`cycle-dot ${
                      idx < completedInCycle
                        ? 'done'
                        : idx === completedInCycle && mode === 'focus'
                          ? 'current'
                          : ''
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Focus Intention & Tag */}
        <div className="intention-box">
          <input
            type="text"
            className="intention-input"
            placeholder="Şu an neye odaklanıyorsun? (isteğe bağlı)"
            value={task}
            onChange={(e) => onTaskChange(e.target.value)}
            maxLength={70}
          />
          <div className="tag-row">
            {FOCUS_TAGS.map((t) => (
              <button
                key={t}
                type="button"
                className={`tag-chip ${tag === t ? 'active' : ''}`}
                onClick={() => onTagChange(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Main Tactile Controls */}
        <div className="timer-controls">
          <button
            className="ctrl-secondary"
            onClick={onReset}
            title="Sıfırla (R)"
            aria-label="Sıfırla"
          >
            <RotateCcw size={18} />
          </button>

          <button
            className={`ctrl-primary ${isRunning ? 'running' : ''}`}
            onClick={onToggleRun}
          >
            {isRunning ? <Pause size={18} /> : <Play size={18} />}
            <span>
              {isRunning
                ? 'Duraklat'
                : isStopwatch && displaySeconds > 0
                  ? 'Devam Et'
                  : 'Odaklanmaya Başla'}
            </span>
          </button>

          <button
            className="ctrl-secondary"
            onClick={onSkip}
            title={isStopwatch ? 'Seansı Bitir ve Sıfırla' : 'Sonraki Aşamaya Geç'}
            aria-label={isStopwatch ? 'Seansı Bitir' : 'Sonraki Aşama'}
            disabled={isStopwatch && displaySeconds === 0}
            style={isStopwatch && displaySeconds === 0 ? { opacity: 0.35, cursor: 'default' } : undefined}
          >
            {isStopwatch ? <Check size={18} /> : <SkipForward size={18} />}
          </button>
        </div>

        {/* Quick Focus Presets or Zero-to-Infinity Hint */}
        {mode === 'focus' && (
          <div className="quick-presets">
            <span className="preset-label">Süre</span>
            {PRESET_DURATIONS.map((m) => (
              <button
                key={m}
                className={`preset-btn ${settings.focusMinutes === m ? 'active' : ''}`}
                onClick={() => onQuickDuration(m)}
              >
                {m} dk
              </button>
            ))}
          </div>
        )}

        {isStopwatch && (
          <div className="quick-presets">
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center' }}>
              Süre sınırı olmadan 00:00&apos;dan başlar · Tamamlanan her 1 dakika bugünün istatistiğine işlenir
            </span>
          </div>
        )}
      </section>

      {/* Right Sidebar Stack */}
      <aside className="side-stack">
        {/* Daily Focus Progress Card */}
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">
              <Target size={14} /> Bugünkü Odaklanma
            </span>
            <button
              className="cal-today-btn"
              onClick={onOpenStats}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <span>İstatistikler</span>
              <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="goal-numbers">
            <div className="goal-big">
              {stats.todayMinutes}
              <span>dk</span>
            </div>
            <div className="goal-target">
              Hedef {settings.dailyGoalMinutes} dk · %{goalPercent}
            </div>
          </div>

          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${goalPercent}%` }} />
          </div>

          <div className="mini-metrics">
            <div className="mini-metric">
              <span className="mini-metric-label">Bugünkü Seans</span>
              <span className="mini-metric-val">{stats.todaySessions} seans</span>
            </div>
            <div className="mini-metric">
              <span className="mini-metric-label">Seri (Streak)</span>
              <span
                className="mini-metric-val"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Flame size={14} /> {stats.currentStreak} gün
              </span>
            </div>
          </div>
        </div>

        {/* Premium B&W Fullscreen Clock Launcher */}
        <button
          type="button"
          className="fs-launch-card"
          onClick={onOpenFullscreen}
        >
          <div className="fs-mini-preview" aria-hidden="true">
            {hours && (
              <>
                <span className="fs-mini-tile">{hours}</span>
                <span className="fs-mini-colon">:</span>
              </>
            )}
            <span className="fs-mini-tile">{mins}</span>
            <span className="fs-mini-colon">:</span>
            <span className="fs-mini-tile">{secs}</span>
          </div>
          <div className="fs-card-title">
            <span>Tam Ekran Siyah-Beyaz Saat</span>
            <Maximize2 size={15} />
          </div>
          <p className="fs-card-desc">
            Flip, İsviçre Kadran ve Minimal monokrom tasarımlarla dikkat dağıtıcıları tamamen kapat.
          </p>
        </button>

        {/* Ambient Soundscape Panel */}
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">
              <Waves size={14} /> Ortam Sesi
            </span>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {formatDurationHuman(stats.totalMinutes)} toplam
            </span>
          </div>

          <div className="ambient-grid">
            {AMBIENT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`ambient-btn ${settings.ambientSound === opt.id ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ ambientSound: opt.id })}
              >
                <span>{opt.label}</span>
                {settings.ambientSound === opt.id && (
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: '#ffffff',
                    }}
                  />
                )}
              </button>
            ))}
          </div>

          {settings.ambientSound !== 'off' && (
            <div className="volume-row">
              <Volume2 size={15} style={{ color: 'var(--text-secondary)' }} />
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={settings.ambientVolume}
                onChange={(e) =>
                  onUpdateSettings({ ambientVolume: parseFloat(e.target.value) })
                }
                className="range-slider"
                aria-label="Ortam sesi seviyesi"
              />
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
