export type TimerMode = 'focus' | 'stopwatch' | 'shortBreak' | 'longBreak';

export type FullscreenClockStyle = 'flip' | 'dial' | 'minimal';

export type FullscreenTheme = 'dark' | 'light';

export type AmbientSound = 'off' | 'rain' | 'brown' | 'white' | 'drone';

export type ActiveTab = 'timer' | 'stats' | 'settings';

export interface FocusSession {
  id: string;
  startedAt: number;
  endedAt: number;
  minutes: number;
  tag: string;
  task: string;
  completed: boolean;
}

export interface DailyFocusRecord {
  date: string; // YYYY-MM-DD (local time)
  totalMinutes: number;
  sessions: FocusSession[];
}

export type FocusHistoryMap = Record<string, DailyFocusRecord>;

export interface TimerSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsUntilLongBreak: number;
  dailyGoalMinutes: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  soundEnabled: boolean;
  tickSoundEnabled: boolean;
  ambientSound: AmbientSound;
  ambientVolume: number; // 0 to 1
  fullscreenClockStyle: FullscreenClockStyle;
  fullscreenTheme: FullscreenTheme;
  fullscreenShowSeconds: boolean;
}

export const FOCUS_TAGS = [
  'Derin Çalışma',
  'Kodlama',
  'Tasarım',
  'Okuma',
  'Ders',
  'Yazı',
] as const;

export const DEFAULT_SETTINGS: TimerSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsUntilLongBreak: 4,
  dailyGoalMinutes: 120,
  autoStartBreaks: false,
  autoStartFocus: false,
  soundEnabled: true,
  tickSoundEnabled: false,
  ambientSound: 'off',
  ambientVolume: 0.35,
  fullscreenClockStyle: 'flip',
  fullscreenTheme: 'dark',
  fullscreenShowSeconds: true,
};
