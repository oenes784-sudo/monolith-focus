import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Contrast,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FullscreenClockStyle,
  FullscreenTheme,
  TimerMode,
} from '../types';
import { splitTimeParts } from '../utils/time';

interface FullscreenClockProps {
  mode: TimerMode;
  displaySeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  completedInCycle: number;
  sessionsUntilLongBreak: number;
  sessionSavedMinutes: number;
  todayMinutes: number;
  task: string;
  tag: string;
  clockStyle: FullscreenClockStyle;
  theme: FullscreenTheme;
  soundEnabled: boolean;
  onToggleRun: () => void;
  onReset: () => void;
  onSkip: () => void;
  onChangeStyle: (style: FullscreenClockStyle) => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onExit: () => void;
}

const MODE_LABELS: Record<TimerMode, string> = {
  focus: 'ODAKLANMA',
  stopwatch: '∞ SONSUZ ODAK',
  shortBreak: 'KISA MOLA',
  longBreak: 'UZUN MOLA',
};

function FlipUnit({
  value,
  badge,
  compact = false,
}: {
  value: string;
  badge?: string;
  compact?: boolean;
}) {
  const prevRef = useRef(value);
  const [flipping, setFlipping] = useState(false);

  useEffect(() => {
    if (prevRef.current !== value) {
      prevRef.current = value;
      setFlipping(true);
      const timer = window.setTimeout(() => setFlipping(false), 360);
      return () => window.clearTimeout(timer);
    }
  }, [value]);

  return (
    <div className="flip-unit-wrap">
      <div
        className={`flip-card ${flipping ? 'is-flipping' : ''} ${compact ? 'compact' : ''}`}
      >
        {badge && <span className="flip-corner-badge">{badge}</span>}
        <span className="flip-digit">{value}</span>
        <div className="flip-hinge" />
        <div className="flip-notch-left" />
        <div className="flip-notch-right" />
      </div>
    </div>
  );
}

export const FullscreenClock: React.FC<FullscreenClockProps> = ({
  mode,
  displaySeconds,
  totalSeconds,
  isRunning,
  completedInCycle,
  sessionsUntilLongBreak,
  sessionSavedMinutes,
  todayMinutes,
  task,
  tag,
  clockStyle,
  theme,
  soundEnabled,
  onToggleRun,
  onReset,
  onSkip,
  onChangeStyle,
  onToggleTheme,
  onToggleSound,
  onExit,
}) => {
  const [isIdle, setIsIdle] = useState(false);
  const idleTimerRef = useRef<number | null>(null);

  const { hours, mins, secs, formatted } = splitTimeParts(displaySeconds);
  const isStopwatch = mode === 'stopwatch';
  const progress = isStopwatch
    ? (displaySeconds % 60) / 60
    : totalSeconds > 0
      ? (totalSeconds - displaySeconds) / totalSeconds
      : 0;

  const wakeHud = () => {
    setIsIdle(false);
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      setIsIdle(true);
    }, 2800);
  };

  useEffect(() => {
    wakeHud();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExit();
      } else if (e.key === '1') {
        onChangeStyle('flip');
        wakeHud();
      } else if (e.key === '2') {
        onChangeStyle('dial');
        wakeHud();
      } else if (e.key === '3') {
        onChangeStyle('minimal');
        wakeHud();
      } else if (e.key.toLowerCase() === 'i') {
        onToggleTheme();
        wakeHud();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [onExit, onChangeStyle, onToggleTheme]);

  // SVG constants for Swiss Horology Dial
  const size = 460;
  const center = size / 2;
  const radius = 204;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);
  const ticks = Array.from({ length: 60 }, (_, i) => i);

  const cycleDisplay = isStopwatch
    ? sessionSavedMinutes > 0
      ? `+${sessionSavedMinutes} DK KAYDEDİLDİ`
      : 'SERBEST AKIŞ'
    : `SEANS ${Math.min(completedInCycle + (mode === 'focus' ? 1 : 0), sessionsUntilLongBreak)} / ${sessionsUntilLongBreak}`;

  return (
    <div
      className={`fs-overlay ${theme === 'light' ? 'theme-light' : ''} ${isIdle ? 'idle' : ''}`}
      onMouseMove={wakeHud}
      onTouchStart={wakeHud}
      onClick={wakeHud}
      role="dialog"
      aria-label="Tam Ekran Pomodoro Saati"
    >
      {/* Top Minimal Status Bar */}
      <div className="fs-top-bar">
        <div className="fs-status-pill">
          <span className={`fs-live-dot ${isRunning ? 'pulsing' : ''}`} />
          <span>{MODE_LABELS[mode]}</span>
          <span className="fs-hide-xs" style={{ opacity: 0.4 }}>·</span>
          <span className="fs-hide-xs">{cycleDisplay}</span>
        </div>

        <div className="fs-status-pill">
          <span>BUGÜN {todayMinutes} DK</span>
          <button
            className="fs-hud-btn"
            onClick={(e) => {
              e.stopPropagation();
              onExit();
            }}
            title="Tam Ekrandan Çık (ESC)"
            style={{ marginLeft: 4 }}
          >
            <Minimize2 size={16} />
            <span className="fs-hide-xs">Çıkış</span>
          </button>
        </div>
      </div>

      {/* Main Monochrome Clock Centerpiece */}
      {clockStyle === 'flip' && (
        <div className="flip-stage">
          <div className={`flip-clock-row ${hours ? 'three-cards' : ''}`}>
            {hours && (
              <>
                <FlipUnit value={hours} badge="SAAT" compact />
                <div className={`flip-colon ${isRunning ? 'running' : ''}`} aria-hidden="true">
                  <span />
                  <span />
                </div>
              </>
            )}
            <FlipUnit
              value={mins}
              badge={hours ? 'DK' : MODE_LABELS[mode]}
              compact={Boolean(hours)}
            />
            <div className={`flip-colon ${isRunning ? 'running' : ''}`} aria-hidden="true">
              <span />
              <span />
            </div>
            <FlipUnit
              value={secs}
              badge={isRunning ? 'AKTİF' : 'DURAKLATILDI'}
              compact={Boolean(hours)}
            />
          </div>

          <div className="fs-meta-whisper">
            <span>{task.trim() ? task.trim() : tag}</span>
            <span style={{ opacity: 0.4 }}>·</span>
            <span>
              {isStopwatch
                ? sessionSavedMinutes > 0
                  ? `+${sessionSavedMinutes} DK`
                  : '∞'
                : `%${Math.round(progress * 100)}`}
            </span>
          </div>
        </div>
      )}

      {clockStyle === 'dial' && (
        <div className="fs-dial-stage">
          <svg
            className="fs-dial-svg"
            viewBox={`0 0 ${size} ${size}`}
            aria-hidden="true"
          >
            {ticks.map((i) => {
              const angle = (i / 60) * 2 * Math.PI;
              const isMajor = i % 5 === 0;
              const outer = 224;
              const inner = isMajor ? 210 : 216;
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
                  stroke="currentColor"
                  strokeOpacity={isMajor ? 0.52 : 0.18}
                  strokeWidth={isMajor ? 2.2 : 1.1}
                  strokeLinecap="round"
                />
              );
            })}

            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeOpacity={0.1}
              strokeWidth={3}
            />

            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{
                transition:
                  isStopwatch && displaySeconds % 60 === 0
                    ? 'none'
                    : 'stroke-dashoffset 0.5s linear',
              }}
            />
          </svg>

          <div className="fs-dial-center">
            <div className="fs-dial-mode">{MODE_LABELS[mode]}</div>
            <div className={`fs-dial-time ${hours ? 'has-hours' : ''}`}>
              {formatted}
            </div>
            {isStopwatch ? (
              <div className="fs-dial-task" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
                {cycleDisplay}
              </div>
            ) : (
              <div className="studio-cycle-dots" style={{ marginTop: 22 }}>
                {Array.from({ length: sessionsUntilLongBreak }).map((_, idx) => (
                  <span
                    key={idx}
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: 'currentColor',
                      opacity:
                        idx < completedInCycle
                          ? 1
                          : idx === completedInCycle && mode === 'focus'
                            ? 0.45
                            : 0.14,
                      transition: 'opacity 0.3s ease',
                    }}
                  />
                ))}
              </div>
            )}
            {(task.trim() || tag) && (
              <div className="fs-dial-task">{task.trim() || tag}</div>
            )}
          </div>
        </div>
      )}

      {clockStyle === 'minimal' && (
        <div className="fs-minimal-stage">
          <div className="fs-meta-whisper">
            <span>{MODE_LABELS[mode]}</span>
            <span style={{ opacity: 0.4 }}>·</span>
            <span>{task.trim() || tag}</span>
          </div>

          <div className={`fs-minimal-time ${hours ? 'has-hours' : ''}`}>
            {formatted}
          </div>

          <div className="fs-minimal-line-wrap">
            <div
              className="fs-minimal-line-fill"
              style={{
                width: `${Math.min(100, Math.max(0, progress * 100))}%`,
                transition:
                  isStopwatch && displaySeconds % 60 === 0
                    ? 'none'
                    : 'width 0.6s linear',
              }}
            />
          </div>

          <div className="fs-meta-whisper">
            <span>{cycleDisplay}</span>
            <span style={{ opacity: 0.4 }}>·</span>
            <span>BUGÜN {todayMinutes} DK</span>
          </div>
        </div>
      )}

      {/* Auto-Hiding Bottom Floating HUD */}
      <div className="fs-bottom-hud" onClick={(e) => e.stopPropagation()}>
        <div className="fs-hud-pill">
          <button
            className={`fs-hud-btn ${isRunning ? '' : 'active'}`}
            onClick={onToggleRun}
            title="Başlat / Duraklat (Boşluk)"
          >
            {isRunning ? <Pause size={16} /> : <Play size={16} />}
            <span className="fs-hide-xs">{isRunning ? 'Duraklat' : 'Başlat'}</span>
          </button>

          <button className="fs-hud-btn" onClick={onReset} title="Sıfırla (R)">
            <RotateCcw size={15} />
          </button>

          <button
            className="fs-hud-btn"
            onClick={onSkip}
            title={isStopwatch ? 'Seansı Bitir ve Sıfırla' : 'Sonraki Aşamaya Geç'}
            disabled={isStopwatch && displaySeconds === 0}
          >
            {isStopwatch ? <Check size={15} /> : <SkipForward size={15} />}
          </button>

          <div className="fs-hud-divider" />

          <button
            className={`fs-hud-btn ${clockStyle === 'flip' ? 'active' : ''}`}
            onClick={() => onChangeStyle('flip')}
            title="Flip Saat (1)"
          >
            Flip
          </button>
          <button
            className={`fs-hud-btn ${clockStyle === 'dial' ? 'active' : ''}`}
            onClick={() => onChangeStyle('dial')}
            title="Kadran Saat (2)"
          >
            Kadran
          </button>
          <button
            className={`fs-hud-btn ${clockStyle === 'minimal' ? 'active' : ''}`}
            onClick={() => onChangeStyle('minimal')}
            title="Minimal Saat (3)"
          >
            Minimal
          </button>

          <div className="fs-hud-divider" />

          <button
            className="fs-hud-btn"
            onClick={onToggleTheme}
            title="Siyah / Beyaz Kontrastı Değiştir (I)"
          >
            <Contrast size={15} />
            <span className="fs-hide-xs">{theme === 'dark' ? 'Siyah' : 'Beyaz'}</span>
          </button>

          <button
            className="fs-hud-btn"
            onClick={onToggleSound}
            title={soundEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
          >
            {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>
        </div>
      </div>
    </div>
  );
};
