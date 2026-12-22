import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Clock,
  Maximize2,
  Settings,
} from 'lucide-react';
import {
  ActiveTab,
  FOCUS_TAGS,
  FocusHistoryMap,
  TimerMode,
  TimerSettings,
} from './types';
import {
  computeStats,
  deleteFocusSession,
  getLocalDateKey,
  loadHistory,
  loadSettings,
  saveHistory,
  saveSettings,
  upsertFocusSession,
} from './utils/storage';
import { splitTimeParts } from './utils/time';
import { soundEngine } from './utils/audio';
import { TimerView } from './components/TimerView';
import { StatsView } from './components/StatsView';
import { SettingsView } from './components/SettingsView';
import { FullscreenClock } from './components/FullscreenClock';

function createSessionId(): string {
  return `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [settings, setSettings] = useState<TimerSettings>(() => loadSettings());
  const [history, setHistory] = useState<FocusHistoryMap>(() => loadHistory());
  const [activeTab, setActiveTab] = useState<ActiveTab>('timer');

  const [mode, setMode] = useState<TimerMode>('focus');
  const [displaySeconds, setDisplaySeconds] = useState<number>(
    () => loadSettings().focusMinutes * 60
  );
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [completedInCycle, setCompletedInCycle] = useState<number>(0);
  const [sessionSavedMinutes, setSessionSavedMinutes] = useState<number>(0);

  const [task, setTask] = useState<string>('');
  const [tag, setTag] = useState<string>(FOCUS_TAGS[0]);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [todayKey, setTodayKey] = useState<string>(() => getLocalDateKey());

  // Wall-clock refs for drift-free accuracy & real-time minute-by-minute date saving
  const targetEndTimeRef = useRef<number | null>(null);
  const stopwatchElapsedMsRef = useRef<number>(0);
  const lastTickTimeRef = useRef<number | null>(null);
  const focusAccumulatedMsRef = useRef<number>(0);
  const activeSessionRef = useRef<{
    id: string;
    startedAt: number;
    dateKey: string;
    recordedMinutes: number;
  } | null>(null);
  const lastDisplayedSecRef = useRef<number>(displaySeconds);
  const enteredNativeFsRef = useRef<boolean>(false);

  const isFocusTrackingMode = mode === 'focus' || mode === 'stopwatch';

  const getModeDurationSeconds = useCallback(
    (m: TimerMode, cfg: TimerSettings = settings): number => {
      if (m === 'stopwatch') return 0;
      if (m === 'focus') return cfg.focusMinutes * 60;
      if (m === 'shortBreak') return cfg.shortBreakMinutes * 60;
      return cfg.longBreakMinutes * 60;
    },
    [settings]
  );

  const totalSeconds = getModeDurationSeconds(mode);

  // Persist settings & history
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // Keep todayKey fresh across midnight
  useEffect(() => {
    const id = window.setInterval(() => {
      const key = getLocalDateKey();
      setTodayKey((prev) => (prev !== key ? key : prev));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Sync ambient audio with running/settings state (active in both Focus and Stopwatch modes)
  useEffect(() => {
    if (settings.ambientSound === 'off') {
      soundEngine.stopAmbient();
    } else if (isRunning && isFocusTrackingMode) {
      soundEngine.setAmbient(settings.ambientSound, settings.ambientVolume);
    } else if (!isRunning || !isFocusTrackingMode) {
      soundEngine.stopAmbient();
    }
    return () => {};
  }, [settings.ambientSound, settings.ambientVolume, isRunning, isFocusTrackingMode]);

  useEffect(() => {
    return () => soundEngine.stopAmbient();
  }, []);

  // Commit N accrued minutes to today's exact date key (shared by Focus & Sıfırdan Sonsuza)
  const creditFocusMinutes = useCallback(
    (minutesToAdd: number, markCompleted = false) => {
      if (minutesToAdd <= 0 && !markCompleted) return;
      const now = Date.now();
      const currentDateKey = getLocalDateKey(new Date(now));
      setTodayKey(currentDateKey);

      // If crossing midnight mid-session, open a fresh session block on the new date
      if (
        !activeSessionRef.current ||
        activeSessionRef.current.dateKey !== currentDateKey
      ) {
        activeSessionRef.current = {
          id: createSessionId(),
          startedAt: now - minutesToAdd * 60_000,
          dateKey: currentDateKey,
          recordedMinutes: 0,
        };
      }

      const nextMinutes = activeSessionRef.current.recordedMinutes + minutesToAdd;
      activeSessionRef.current.recordedMinutes = nextMinutes;
      setSessionSavedMinutes(nextMinutes);

      if (nextMinutes <= 0) return;

      const defaultLabel =
        mode === 'stopwatch' && !task.trim() ? 'Serbest Odak (∞)' : task.trim();

      const sessionSnapshot = {
        id: activeSessionRef.current.id,
        startedAt: activeSessionRef.current.startedAt,
        endedAt: now,
        minutes: nextMinutes,
        tag,
        task: defaultLabel,
        completed: markCompleted,
      };

      setHistory((prev) =>
        upsertFocusSession(prev, currentDateKey, sessionSnapshot)
      );
    },
    [tag, task, mode]
  );

  // Handle countdown completion & phase transition
  const handlePhaseComplete = useCallback(() => {
    if (mode === 'focus') {
      const remainingFullMin = Math.round(focusAccumulatedMsRef.current / 60_000);
      if (remainingFullMin > 0) {
        creditFocusMinutes(remainingFullMin, true);
      } else {
        creditFocusMinutes(0, true);
      }
      focusAccumulatedMsRef.current = 0;
      activeSessionRef.current = null;
      setSessionSavedMinutes(0);

      if (settings.soundEnabled) {
        soundEngine.playCompleteChime(false);
      }

      const nextCycleCount = completedInCycle + 1;
      const shouldLongBreak = nextCycleCount >= settings.sessionsUntilLongBreak;
      const nextMode: TimerMode = shouldLongBreak ? 'longBreak' : 'shortBreak';
      const nextDuration = getModeDurationSeconds(nextMode);

      setCompletedInCycle(shouldLongBreak ? 0 : nextCycleCount);
      setMode(nextMode);
      setDisplaySeconds(nextDuration);
      lastDisplayedSecRef.current = nextDuration;

      if (settings.autoStartBreaks) {
        targetEndTimeRef.current = Date.now() + nextDuration * 1000;
        lastTickTimeRef.current = Date.now();
        setIsRunning(true);
      } else {
        targetEndTimeRef.current = null;
        lastTickTimeRef.current = null;
        setIsRunning(false);
      }
    } else if (mode === 'shortBreak' || mode === 'longBreak') {
      if (settings.soundEnabled) {
        soundEngine.playCompleteChime(true);
      }

      const nextDuration = getModeDurationSeconds('focus');
      setMode('focus');
      setDisplaySeconds(nextDuration);
      lastDisplayedSecRef.current = nextDuration;
      focusAccumulatedMsRef.current = 0;
      activeSessionRef.current = null;
      setSessionSavedMinutes(0);

      if (settings.autoStartFocus) {
        targetEndTimeRef.current = Date.now() + nextDuration * 1000;
        lastTickTimeRef.current = Date.now();
        setIsRunning(true);
      } else {
        targetEndTimeRef.current = null;
        lastTickTimeRef.current = null;
        setIsRunning(false);
      }
    }
  }, [
    mode,
    completedInCycle,
    settings,
    creditFocusMinutes,
    getModeDurationSeconds,
  ]);

  // Drift-free wall-clock loop for both Countdown and Zero-to-Infinity Stopwatch
  useEffect(() => {
    if (!isRunning) return;

    const interval = window.setInterval(() => {
      const now = Date.now();

      if (lastTickTimeRef.current === null) {
        lastTickTimeRef.current = now;
      }

      const deltaMs = Math.max(0, now - lastTickTimeRef.current);
      lastTickTimeRef.current = now;

      // Accrue real focus minutes incrementally in BOTH Focus & Sıfırdan Sonsuza modes
      if (mode === 'focus' || mode === 'stopwatch') {
        focusAccumulatedMsRef.current += deltaMs;
        if (focusAccumulatedMsRef.current >= 60_000) {
          const fullMinutes = Math.floor(focusAccumulatedMsRef.current / 60_000);
          focusAccumulatedMsRef.current -= fullMinutes * 60_000;
          creditFocusMinutes(fullMinutes, false);
        }
      }

      if (mode === 'stopwatch') {
        stopwatchElapsedMsRef.current += deltaMs;
        const elapsedSecs = Math.floor(stopwatchElapsedMsRef.current / 1000);
        if (elapsedSecs !== lastDisplayedSecRef.current) {
          lastDisplayedSecRef.current = elapsedSecs;
          setDisplaySeconds(elapsedSecs);
          if (settings.tickSoundEnabled) {
            soundEngine.playTick();
          }
        }
      } else {
        if (targetEndTimeRef.current === null) {
          targetEndTimeRef.current = now + displaySeconds * 1000;
        }
        const msLeft = targetEndTimeRef.current - now;
        const secsLeft = Math.max(0, Math.ceil(msLeft / 1000));

        if (secsLeft !== lastDisplayedSecRef.current) {
          lastDisplayedSecRef.current = secsLeft;
          setDisplaySeconds(secsLeft);
          if (secsLeft > 0 && settings.tickSoundEnabled && mode === 'focus') {
            soundEngine.playTick();
          }
        }

        if (msLeft <= 0) {
          handlePhaseComplete();
        }
      }
    }, 200);

    return () => window.clearInterval(interval);
  }, [
    isRunning,
    mode,
    displaySeconds,
    settings.tickSoundEnabled,
    creditFocusMinutes,
    handlePhaseComplete,
  ]);

  // Live document title
  useEffect(() => {
    const { formatted } = splitTimeParts(displaySeconds);
    const phaseText =
      mode === 'stopwatch'
        ? '∞ Sonsuz'
        : mode === 'focus'
          ? 'Odak'
          : mode === 'shortBreak'
            ? 'Kısa Mola'
            : 'Uzun Mola';
    document.title = isRunning
      ? `${formatted} · ${phaseText} — MONOLITH`
      : `MONOLITH — Focus Timer`;
  }, [displaySeconds, isRunning, mode]);

  // Sync browser native fullscreen exit (e.g. pressing ESC) with React state
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && enteredNativeFsRef.current) {
        enteredNativeFsRef.current = false;
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleRun = useCallback(() => {
    if (settings.soundEnabled) {
      soundEngine.playSwitchClick();
    }
    setIsRunning((prev) => {
      if (!prev) {
        const now = Date.now();
        if (mode === 'stopwatch') {
          targetEndTimeRef.current = null;
        } else {
          targetEndTimeRef.current = now + displaySeconds * 1000;
        }
        lastTickTimeRef.current = now;
        if ((mode === 'focus' || mode === 'stopwatch') && !activeSessionRef.current) {
          activeSessionRef.current = {
            id: createSessionId(),
            startedAt: now,
            dateKey: getLocalDateKey(new Date(now)),
            recordedMinutes: 0,
          };
        }
        return true;
      } else {
        targetEndTimeRef.current = null;
        lastTickTimeRef.current = null;
        return false;
      }
    });
  }, [displaySeconds, mode, settings.soundEnabled]);

  const resetTimer = useCallback(() => {
    setIsRunning(false);
    targetEndTimeRef.current = null;
    lastTickTimeRef.current = null;
    stopwatchElapsedMsRef.current = 0;
    focusAccumulatedMsRef.current = 0;
    activeSessionRef.current = null;
    setSessionSavedMinutes(0);
    const dur = getModeDurationSeconds(mode);
    setDisplaySeconds(dur);
    lastDisplayedSecRef.current = dur;
  }, [mode, getModeDurationSeconds]);

  const selectMode = useCallback(
    (nextMode: TimerMode) => {
      // If leaving a stopwatch session that had saved minutes, mark it cleanly completed
      if (mode === 'stopwatch' && activeSessionRef.current && activeSessionRef.current.recordedMinutes > 0) {
        creditFocusMinutes(0, true);
      }
      setIsRunning(false);
      targetEndTimeRef.current = null;
      lastTickTimeRef.current = null;
      stopwatchElapsedMsRef.current = 0;
      focusAccumulatedMsRef.current = 0;
      activeSessionRef.current = null;
      setSessionSavedMinutes(0);
      setMode(nextMode);
      const dur = getModeDurationSeconds(nextMode);
      setDisplaySeconds(dur);
      lastDisplayedSecRef.current = dur;
    },
    [mode, creditFocusMinutes, getModeDurationSeconds]
  );

  const skipOrFinishPhase = useCallback(() => {
    if (mode === 'stopwatch') {
      // Finalize current stopwatch session and reset cleanly to 00:00
      if (activeSessionRef.current && activeSessionRef.current.recordedMinutes > 0) {
        creditFocusMinutes(0, true);
        if (settings.soundEnabled) {
          soundEngine.playCompleteChime(false);
        }
      }
      setIsRunning(false);
      targetEndTimeRef.current = null;
      lastTickTimeRef.current = null;
      stopwatchElapsedMsRef.current = 0;
      focusAccumulatedMsRef.current = 0;
      activeSessionRef.current = null;
      setSessionSavedMinutes(0);
      setDisplaySeconds(0);
      lastDisplayedSecRef.current = 0;
      return;
    }

    setIsRunning(false);
    targetEndTimeRef.current = null;
    lastTickTimeRef.current = null;
    focusAccumulatedMsRef.current = 0;
    activeSessionRef.current = null;
    setSessionSavedMinutes(0);

    if (mode === 'focus') {
      const nextCycleCount = completedInCycle + 1;
      const shouldLong = nextCycleCount >= settings.sessionsUntilLongBreak;
      const nextMode: TimerMode = shouldLong ? 'longBreak' : 'shortBreak';
      setCompletedInCycle(shouldLong ? 0 : nextCycleCount);
      setMode(nextMode);
      const dur = getModeDurationSeconds(nextMode);
      setDisplaySeconds(dur);
      lastDisplayedSecRef.current = dur;
    } else {
      setMode('focus');
      const dur = getModeDurationSeconds('focus');
      setDisplaySeconds(dur);
      lastDisplayedSecRef.current = dur;
    }
  }, [
    mode,
    completedInCycle,
    settings.sessionsUntilLongBreak,
    settings.soundEnabled,
    creditFocusMinutes,
    getModeDurationSeconds,
  ]);

  const updateSettings = useCallback(
    (partial: Partial<TimerSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        if (!isRunning) {
          if (mode === 'focus' && partial.focusMinutes !== undefined) {
            setDisplaySeconds(next.focusMinutes * 60);
            lastDisplayedSecRef.current = next.focusMinutes * 60;
          } else if (mode === 'shortBreak' && partial.shortBreakMinutes !== undefined) {
            setDisplaySeconds(next.shortBreakMinutes * 60);
            lastDisplayedSecRef.current = next.shortBreakMinutes * 60;
          } else if (mode === 'longBreak' && partial.longBreakMinutes !== undefined) {
            setDisplaySeconds(next.longBreakMinutes * 60);
            lastDisplayedSecRef.current = next.longBreakMinutes * 60;
          }
        }
        return next;
      });
    },
    [isRunning, mode]
  );

  const handleQuickDuration = useCallback((mins: number) => {
    setIsRunning(false);
    targetEndTimeRef.current = null;
    lastTickTimeRef.current = null;
    focusAccumulatedMsRef.current = 0;
    activeSessionRef.current = null;
    setSessionSavedMinutes(0);
    setSettings((prev) => ({ ...prev, focusMinutes: mins }));
    setDisplaySeconds(mins * 60);
    lastDisplayedSecRef.current = mins * 60;
  }, []);

  const openFullscreen = useCallback(() => {
    setIsFullscreen(true);
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement
          .requestFullscreen()
          .then(() => {
            enteredNativeFsRef.current = true;
          })
          .catch(() => {
            enteredNativeFsRef.current = false;
          });
      }
    } catch {
      enteredNativeFsRef.current = false;
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    enteredNativeFsRef.current = false;
    setIsFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Ignore
    }
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        toggleRun();
      } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        resetTimer();
      } else if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        if (isFullscreen) {
          exitFullscreen();
        } else {
          openFullscreen();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleRun, resetTimer, isFullscreen, openFullscreen, exitFullscreen]);

  const handleDeleteSession = useCallback((dateKey: string, sessionId: string) => {
    setHistory((prev) => deleteFocusSession(prev, dateKey, sessionId));
  }, []);

  const handleAddManualSession = useCallback(
    (dateKey: string, minutes: number, sessionTag: string, sessionTask: string) => {
      const now = Date.now();
      const newSession = {
        id: createSessionId(),
        startedAt: now - minutes * 60_000,
        endedAt: now,
        minutes,
        tag: sessionTag,
        task: sessionTask,
        completed: true,
      };
      setHistory((prev) => upsertFocusSession(prev, dateKey, newSession));
    },
    []
  );

  const handleClearHistory = useCallback(() => {
    setHistory({});
    activeSessionRef.current = null;
    focusAccumulatedMsRef.current = 0;
    setSessionSavedMinutes(0);
  }, []);

  const stats = useMemo(() => computeStats(history, todayKey), [history, todayKey]);

  return (
    <div className="app-shell">
      {/* Top Studio Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Clock size={17} strokeWidth={2.4} />
          </div>
          <div className="brand-text">
            <span className="brand-name">MONOLITH</span>
            <span className="brand-sub">FOCUS STUDIO</span>
          </div>
        </div>

        <nav className="nav-pills desktop-nav" aria-label="Ana Menü">
          <button
            type="button"
            className={`nav-pill ${activeTab === 'timer' ? 'active' : ''}`}
            onClick={() => setActiveTab('timer')}
          >
            <Clock size={14} />
            <span>Odak</span>
          </button>
          <button
            type="button"
            className={`nav-pill ${activeTab === 'stats' ? 'active' : ''}`}
            onClick={() => setActiveTab('stats')}
          >
            <BarChart3 size={14} />
            <span>İstatistikler</span>
          </button>
          <button
            type="button"
            className={`nav-pill ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <Settings size={14} />
            <span>Ayarlar</span>
          </button>
        </nav>

        <div className="topbar-right">
          <button
            type="button"
            className="today-badge"
            onClick={() => setActiveTab('stats')}
            title="Bugünkü odaklanma istatistiklerine git"
          >
            <span className="today-dot" />
            <span className="today-label">Bugün</span>
            <strong>{stats.todayMinutes} dk</strong>
          </button>

          <button
            type="button"
            className="icon-btn primary-outline"
            onClick={openFullscreen}
            title="Tam Ekran Siyah-Beyaz Pomodoro Saati (F)"
          >
            <Maximize2 size={14} />
            <span className="fs-btn-text">Tam Ekran</span>
          </button>
        </div>
      </header>

      {/* Main Stage */}
      <main className="main-stage">
        {activeTab === 'timer' && (
          <TimerView
            mode={mode}
            displaySeconds={displaySeconds}
            totalSeconds={totalSeconds}
            isRunning={isRunning}
            completedInCycle={completedInCycle}
            sessionSavedMinutes={sessionSavedMinutes}
            settings={settings}
            stats={stats}
            task={task}
            tag={tag}
            onSelectMode={selectMode}
            onToggleRun={toggleRun}
            onReset={resetTimer}
            onSkip={skipOrFinishPhase}
            onTaskChange={setTask}
            onTagChange={setTag}
            onQuickDuration={handleQuickDuration}
            onUpdateSettings={updateSettings}
            onOpenFullscreen={openFullscreen}
            onOpenStats={() => setActiveTab('stats')}
          />
        )}

        {activeTab === 'stats' && (
          <StatsView
            history={history}
            stats={stats}
            todayKey={todayKey}
            dailyGoalMinutes={settings.dailyGoalMinutes}
            onDeleteSession={handleDeleteSession}
            onAddManualSession={handleAddManualSession}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdate={updateSettings}
            onClearHistory={handleClearHistory}
          />
        )}
      </main>

      {/* Minimal Keyboard Hints Footer (Desktop) */}
      <footer className="app-footer">
        <div className="shortcut-list">
          <span>
            <kbd className="kbd">Boşluk</kbd> Başlat / Duraklat
          </span>
          <span>
            <kbd className="kbd">R</kbd> Sıfırla
          </span>
          <span>
            <kbd className="kbd">F</kbd> Tam Ekran Siyah-Beyaz Saat
          </span>
        </div>
        <div>Odaklandığın her 1 dakika otomatik olarak bugünün tarihine ({todayKey}) kaydedilir.</div>
      </footer>

      {/* Mobile Sticky Bottom Navigation Bar */}
      <nav className="mobile-bottom-nav" aria-label="Mobil Menü">
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === 'timer' ? 'active' : ''}`}
          onClick={() => setActiveTab('timer')}
        >
          <Clock size={19} />
          <span>Odak</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === 'stats' ? 'active' : ''}`}
          onClick={() => setActiveTab('stats')}
        >
          <BarChart3 size={19} />
          <span>İstatistik</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          <Settings size={19} />
          <span>Ayarlar</span>
        </button>
        <button
          type="button"
          className="mobile-nav-item"
          onClick={openFullscreen}
        >
          <Maximize2 size={19} />
          <span>Tam Ekran</span>
        </button>
      </nav>

      {/* Premium Fullscreen Black & White Pomodoro Clock */}
      {isFullscreen && (
        <FullscreenClock
          mode={mode}
          displaySeconds={displaySeconds}
          totalSeconds={totalSeconds}
          isRunning={isRunning}
          completedInCycle={completedInCycle}
          sessionsUntilLongBreak={settings.sessionsUntilLongBreak}
          sessionSavedMinutes={sessionSavedMinutes}
          todayMinutes={stats.todayMinutes}
          task={task}
          tag={tag}
          clockStyle={settings.fullscreenClockStyle}
          theme={settings.fullscreenTheme}
          soundEnabled={settings.soundEnabled}
          onToggleRun={toggleRun}
          onReset={resetTimer}
          onSkip={skipOrFinishPhase}
          onChangeStyle={(style) => updateSettings({ fullscreenClockStyle: style })}
          onToggleTheme={() =>
            updateSettings({
              fullscreenTheme: settings.fullscreenTheme === 'dark' ? 'light' : 'dark',
            })
          }
          onToggleSound={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
          onExit={exitFullscreen}
        />
      )}
    </div>
  );
}
