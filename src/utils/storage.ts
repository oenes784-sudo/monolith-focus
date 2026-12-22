import {
  DEFAULT_SETTINGS,
  DailyFocusRecord,
  FocusHistoryMap,
  FocusSession,
  TimerSettings,
} from '../types';

const HISTORY_STORAGE_KEY = 'monolith_focus_history_v1';
const SETTINGS_STORAGE_KEY = 'monolith_focus_settings_v1';

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function formatTurkishDate(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(date);
}

export function formatTurkishShortDate(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function formatTimeHM(timestamp: number): string {
  return new Intl.DateTimeFormat('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

export function formatDurationHuman(totalMinutes: number): string {
  if (totalMinutes <= 0) return '0 dk';
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins} dk`;
  if (mins === 0) return `${hours} sa`;
  return `${hours} sa ${mins} dk`;
}

export function loadHistory(): FocusHistoryMap {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as FocusHistoryMap;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

export function saveHistory(history: FocusHistoryMap): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadSettings(): TimerSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<TimerSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: TimerSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function recalcTotal(sessions: FocusSession[]): number {
  return sessions.reduce((sum, s) => sum + Math.max(0, Math.round(s.minutes)), 0);
}

/**
 * Deterministically upserts a live or completed focus session onto a specific date key.
 * Guarantees exact minute totals with zero double-counting.
 */
export function upsertFocusSession(
  history: FocusHistoryMap,
  dateKey: string,
  session: FocusSession
): FocusHistoryMap {
  const existingDay: DailyFocusRecord = history[dateKey] ?? {
    date: dateKey,
    totalMinutes: 0,
    sessions: [],
  };

  const idx = existingDay.sessions.findIndex((s) => s.id === session.id);
  const updatedSessions =
    idx >= 0
      ? existingDay.sessions.map((s, i) => (i === idx ? session : s))
      : [...existingDay.sessions, session];

  const updatedDay: DailyFocusRecord = {
    date: dateKey,
    sessions: updatedSessions,
    totalMinutes: recalcTotal(updatedSessions),
  };

  return {
    ...history,
    [dateKey]: updatedDay,
  };
}

export function deleteFocusSession(
  history: FocusHistoryMap,
  dateKey: string,
  sessionId: string
): FocusHistoryMap {
  const existingDay = history[dateKey];
  if (!existingDay) return history;

  const updatedSessions = existingDay.sessions.filter((s) => s.id !== sessionId);
  const next = { ...history };
  if (updatedSessions.length === 0) {
    delete next[dateKey];
  } else {
    next[dateKey] = {
      date: dateKey,
      sessions: updatedSessions,
      totalMinutes: recalcTotal(updatedSessions),
    };
  }
  return next;
}

export interface ComputedStats {
  todayMinutes: number;
  todaySessions: number;
  totalMinutes: number;
  totalSessions: number;
  activeDaysCount: number;
  dailyAverageMinutes: number;
  currentStreak: number;
  longestStreak: number;
  bestDay: { date: string; minutes: number } | null;
}

export function computeStats(history: FocusHistoryMap, todayKey: string): ComputedStats {
  const entries = Object.values(history).filter((d) => d.totalMinutes > 0);
  const todayRecord = history[todayKey];

  let totalMinutes = 0;
  let totalSessions = 0;
  let bestDay: { date: string; minutes: number } | null = null;

  for (const day of entries) {
    totalMinutes += day.totalMinutes;
    totalSessions += day.sessions.length;
    if (!bestDay || day.totalMinutes > bestDay.minutes) {
      bestDay = { date: day.date, minutes: day.totalMinutes };
    }
  }

  const activeDaysCount = entries.length;
  const dailyAverageMinutes =
    activeDaysCount > 0 ? Math.round(totalMinutes / activeDaysCount) : 0;

  // Calculate current streak (up to today or yesterday)
  const todayDate = parseLocalDateKey(todayKey);
  let currentStreak = 0;
  let cursor = todayDate;

  if ((history[todayKey]?.totalMinutes ?? 0) === 0) {
    cursor = addDays(todayDate, -1);
  }

  while (true) {
    const key = getLocalDateKey(cursor);
    if ((history[key]?.totalMinutes ?? 0) > 0) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  // Calculate longest streak across all recorded dates
  const sortedDates = entries.map((e) => e.date).sort();
  let longestStreak = 0;
  let runningStreak = 0;
  let prevDate: Date | null = null;

  for (const dateStr of sortedDates) {
    const d = parseLocalDateKey(dateStr);
    if (prevDate) {
      const diffDays = Math.round((d.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
      runningStreak = diffDays === 1 ? runningStreak + 1 : 1;
    } else {
      runningStreak = 1;
    }
    if (runningStreak > longestStreak) longestStreak = runningStreak;
    prevDate = d;
  }

  return {
    todayMinutes: todayRecord?.totalMinutes ?? 0,
    todaySessions: todayRecord?.sessions.length ?? 0,
    totalMinutes,
    totalSessions,
    activeDaysCount,
    dailyAverageMinutes,
    currentStreak,
    longestStreak,
    bestDay,
  };
}

export function exportHistoryCSV(history: FocusHistoryMap): string {
  const header = 'Tarih,Toplam Dakika,Seans Sayisi,Detaylar\n';
  const rows = Object.values(history)
    .filter((d) => d.totalMinutes > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((day) => {
      const details = day.sessions
        .map((s) => `${formatTimeHM(s.startedAt)} ${s.tag} (${s.minutes}dk)${s.task ? ` - ${s.task}` : ''}`)
        .join(' | ')
        .replace(/"/g, '""');
      return `${day.date},${day.totalMinutes},${day.sessions.length},"${details}"`;
    });
  return header + rows.join('\n');
}
