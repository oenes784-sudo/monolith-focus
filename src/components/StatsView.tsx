import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Flame,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { FOCUS_TAGS, FocusHistoryMap, FocusSession } from '../types';
import {
  ComputedStats,
  addDays,
  exportHistoryCSV,
  formatDurationHuman,
  formatTimeHM,
  formatTurkishDate,
  formatTurkishShortDate,
  getLocalDateKey,
  parseLocalDateKey,
} from '../utils/storage';

interface StatsViewProps {
  history: FocusHistoryMap;
  stats: ComputedStats;
  todayKey: string;
  dailyGoalMinutes: number;
  onDeleteSession: (dateKey: string, sessionId: string) => void;
  onAddManualSession: (dateKey: string, minutes: number, tag: string, task: string) => void;
}

const WEEKDAYS_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

export const StatsView: React.FC<StatsViewProps> = ({
  history,
  stats,
  todayKey,
  dailyGoalMinutes,
  onDeleteSession,
  onAddManualSession,
}) => {
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const initialDate = parseLocalDateKey(todayKey);
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth());

  const [showManualForm, setShowManualForm] = useState(false);
  const [manualMinutes, setManualMinutes] = useState('25');
  const [manualTag, setManualTag] = useState<string>(FOCUS_TAGS[0]);
  const [manualTask, setManualTask] = useState('');

  const monthTitle = useMemo(() => {
    return new Intl.DateTimeFormat('tr-TR', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(viewYear, viewMonth, 1));
  }, [viewYear, viewMonth]);

  // Build Monday-first calendar cells for viewYear / viewMonth
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Convert Sunday=0..Saturday=6 to Monday=0..Sunday=6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: Array<{
      dateKey: string | null;
      dayNum: number | null;
      minutes: number;
    }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateKey: null, dayNum: null, minutes: 0 });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const minutes = history[dateKey]?.totalMinutes ?? 0;
      cells.push({ dateKey, dayNum: day, minutes });
    }

    return cells;
  }, [viewYear, viewMonth, history]);

  const monthTotalMinutes = useMemo(() => {
    return calendarCells.reduce((acc, c) => acc + c.minutes, 0);
  }, [calendarCells]);

  // Last 14 days series
  const last14Days = useMemo(() => {
    const todayDate = parseLocalDateKey(todayKey);
    const list: { dateKey: string; label: string; minutes: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = addDays(todayDate, -i);
      const key = getLocalDateKey(d);
      list.push({
        dateKey: key,
        label: formatTurkishShortDate(key),
        minutes: history[key]?.totalMinutes ?? 0,
      });
    }
    return list;
  }, [history, todayKey]);

  const maxBarMinutes = useMemo(() => {
    const maxVal = Math.max(...last14Days.map((d) => d.minutes), 30);
    return maxVal;
  }, [last14Days]);

  const selectedDayRecord = history[selectedDateKey];
  const selectedDayMinutes = selectedDayRecord?.totalMinutes ?? 0;
  const selectedDaySessions: FocusSession[] = useMemo(() => {
    if (!selectedDayRecord) return [];
    return [...selectedDayRecord.sessions].sort((a, b) => b.startedAt - a.startedAt);
  }, [selectedDayRecord]);

  const allRecordedDates = useMemo(() => {
    return Object.values(history)
      .filter((d) => d.totalMinutes > 0)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [history]);

  const getIntensityClass = (minutes: number): string => {
    if (minutes <= 0) return '';
    const ratio = minutes / Math.max(dailyGoalMinutes, 30);
    if (ratio >= 1) return 'level-4';
    if (ratio >= 0.6) return 'level-3';
    if (ratio >= 0.25) return 'level-2';
    return 'level-1';
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    const t = parseLocalDateKey(todayKey);
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDateKey(todayKey);
  };

  const handleSelectDate = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    const d = parseLocalDateKey(dateKey);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = parseInt(manualMinutes, 10);
    if (Number.isNaN(mins) || mins < 1 || mins > 720) return;
    onAddManualSession(selectedDateKey, mins, manualTag, manualTask.trim());
    setManualTask('');
    setShowManualForm(false);
  };

  const handleExportCSV = () => {
    const csv = exportHistoryCSV(history);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `monolith-odak-kayitlari-${todayKey}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="stats-view">
      {/* KPI Overview */}
      <section className="stats-kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Bugün</span>
            <Clock size={14} />
          </div>
          <div className="kpi-value">{stats.todayMinutes} dk</div>
          <div className="kpi-sub">
            {formatDurationHuman(stats.todayMinutes)} · {stats.todaySessions} seans
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Aktif Seri</span>
            <Flame size={14} />
          </div>
          <div className="kpi-value">{stats.currentStreak} gün</div>
          <div className="kpi-sub">En uzun seri: {stats.longestStreak} gün</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Toplam Odak</span>
            <TrendingUp size={14} />
          </div>
          <div className="kpi-value">{formatDurationHuman(stats.totalMinutes)}</div>
          <div className="kpi-sub">
            {stats.totalMinutes} dk · Günlük ort. {stats.dailyAverageMinutes} dk
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>En İyi Gün</span>
            <Award size={14} />
          </div>
          <div className="kpi-value">
            {stats.bestDay ? `${stats.bestDay.minutes} dk` : '—'}
          </div>
          <div className="kpi-sub">
            {stats.bestDay ? formatTurkishShortDate(stats.bestDay.date) : 'Henüz kayıt yok'}
          </div>
        </div>
      </section>

      {/* Monthly Date Calendar + Day Detail Inspector */}
      <section className="stats-main-grid">
        <div className="panel">
          <div className="calendar-header">
            <div>
              <div className="panel-title" style={{ marginBottom: 4 }}>
                <CalendarIcon size={14} /> Tarih Bazlı Odak Takvimi
              </div>
              <div className="calendar-month-title">
                {monthTitle}
                <span
                  style={{
                    marginLeft: 10,
                    fontSize: '0.78rem',
                    fontWeight: 400,
                    color: 'var(--text-muted)',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  ({formatDurationHuman(monthTotalMinutes)})
                </span>
              </div>
            </div>

            <div className="cal-nav-group">
              <button className="cal-today-btn" onClick={jumpToToday}>
                Bugün
              </button>
              <button className="cal-nav-btn" onClick={prevMonth} aria-label="Önceki Ay">
                <ChevronLeft size={16} />
              </button>
              <button className="cal-nav-btn" onClick={nextMonth} aria-label="Sonraki Ay">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="calendar-weekdays">
            {WEEKDAYS_TR.map((day) => (
              <div key={day} className="calendar-weekday">
                {day}
              </div>
            ))}
          </div>

          <div className="calendar-grid">
            {calendarCells.map((cell, idx) => {
              if (!cell.dateKey) {
                return <div key={`empty-${idx}`} className="cal-cell empty" />;
              }
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDateKey;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey!)}
                  className={`cal-cell ${getIntensityClass(cell.minutes)} ${
                    isToday ? 'is-today' : ''
                  } ${isSelected ? 'selected' : ''}`}
                  title={`${cell.dateKey}: ${cell.minutes} dakika`}
                >
                  <span className="cal-day-num">{cell.dayNum}</span>
                  {cell.minutes > 0 ? (
                    <span className="cal-day-mins">{cell.minutes} dk</span>
                  ) : (
                    <span className="cal-day-empty-dot" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date Detail Inspector */}
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Seçili Tarih Kaydı</span>
            <button
              type="button"
              className="cal-today-btn"
              onClick={() => setShowManualForm((v) => !v)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <Plus size={13} />
              <span>Manuel Ekle</span>
            </button>
          </div>

          <div className="day-inspector-date">{formatTurkishDate(selectedDateKey)}</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            {selectedDateKey}
            {selectedDateKey === todayKey ? ' · BUGÜN' : ''}
          </div>

          <div className="day-inspector-summary">
            <div>
              <div className="day-total-big">
                {selectedDayMinutes}
                <span>dk</span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                {formatDurationHuman(selectedDayMinutes)} odaklanıldı
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.88rem' }}>
                {selectedDaySessions.length} seans
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 3 }}>
                Hedef: %{Math.min(100, Math.round((selectedDayMinutes / Math.max(dailyGoalMinutes, 1)) * 100))}
              </div>
            </div>
          </div>

          {selectedDaySessions.length === 0 ? (
            <div className="empty-day-box">
              Bu tarihte henüz odaklanma kaydı yok. Zamanlayıcıyı başlattığında odaklandığın her dakika otomatik olarak bu tarihe işlenir.
            </div>
          ) : (
            <div className="session-list">
              {selectedDaySessions.map((session) => (
                <div key={session.id} className="session-item">
                  <div className="session-meta">
                    <span className="session-title">
                      {session.task ? session.task : session.tag}
                    </span>
                    <span className="session-sub">
                      {formatTimeHM(session.startedAt)} – {formatTimeHM(session.endedAt)} · {session.tag}
                    </span>
                  </div>
                  <div className="session-right">
                    <span className="session-mins-pill">{session.minutes} dk</span>
                    <button
                      type="button"
                      className="session-del-btn"
                      onClick={() => onDeleteSession(selectedDateKey, session.id)}
                      title="Bu seansı sil"
                      aria-label="Seansı sil"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {showManualForm && (
            <form className="manual-form" onSubmit={handleManualSubmit}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                {selectedDateKey} tarihine çevrimdışı odak süresi ekle:
              </div>
              <div className="manual-row">
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={manualMinutes}
                  onChange={(e) => setManualMinutes(e.target.value)}
                  className="field-input"
                  style={{ width: 88 }}
                  placeholder="dk"
                  required
                />
                <select
                  value={manualTag}
                  onChange={(e) => setManualTag(e.target.value)}
                  className="field-input"
                  style={{ flex: 1, backgroundColor: '#131317' }}
                >
                  {FOCUS_TAGS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="manual-row">
                <input
                  type="text"
                  value={manualTask}
                  onChange={(e) => setManualTask(e.target.value)}
                  className="field-input"
                  style={{ flex: 1 }}
                  placeholder="Not (ör. Kitap okuma)"
                />
                <button type="submit" className="btn-small-white">
                  Kaydet
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Last 14 Days Trend Chart */}
      <section className="panel">
        <div className="panel-header">
          <span className="panel-title">
            <BarChart3 size={14} /> Son 14 Günlük Odaklanma (Dakika)
          </span>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            Bir güne tıklayarak detayını incele
          </span>
        </div>

        <div className="bar-chart-wrap">
          {last14Days.map((day) => {
            const pct = day.minutes > 0 ? Math.max(6, Math.round((day.minutes / maxBarMinutes) * 100)) : 2;
            const isSelected = day.dateKey === selectedDateKey;
            const hitGoal = day.minutes >= dailyGoalMinutes;
            return (
              <div
                key={day.dateKey}
                className={`bar-col ${isSelected ? 'selected' : ''} ${hitGoal ? 'has-high' : ''}`}
                onClick={() => handleSelectDate(day.dateKey)}
                title={`${day.dateKey}: ${day.minutes} dk`}
              >
                <span className="bar-val">{day.minutes > 0 ? day.minutes : ''}</span>
                <div className="bar-track">
                  <div className="bar-fill" style={{ height: `${pct}%` }} />
                </div>
                <span className="bar-date">{day.label.split(' ')[0]}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Chronological Date Archive Table */}
      <section className="panel">
        <div className="panel-header">
          <span className="panel-title">Tarih Kayıt Arşivi</span>
          {allRecordedDates.length > 0 && (
            <button
              type="button"
              className="cal-today-btn"
              onClick={handleExportCSV}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Download size={13} />
              <span>CSV İndir</span>
            </button>
          )}
        </div>

        {allRecordedDates.length === 0 ? (
          <div className="empty-day-box">
            Henüz kayıtlı bir gün bulunmuyor. İlk odaklanma seansını başlattığında gün gün tüm dakikaların burada tarih bazlı listelenecek.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="history-log-table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Odak Süresi</th>
                  <th>Seans</th>
                  <th>Günlük Hedef</th>
                </tr>
              </thead>
              <tbody>
                {allRecordedDates.map((day) => {
                  const pct = Math.min(
                    100,
                    Math.round((day.totalMinutes / Math.max(dailyGoalMinutes, 1)) * 100)
                  );
                  return (
                    <tr
                      key={day.date}
                      onClick={() => handleSelectDate(day.date)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>
                        <div style={{ fontWeight: 500, textTransform: 'capitalize' }}>
                          {formatTurkishDate(day.date)}
                        </div>
                        <div
                          style={{
                            fontSize: '0.7rem',
                            color: 'var(--text-muted)',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {day.date}
                        </div>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 500 }}>
                        {day.totalMinutes} dk{' '}
                        <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                          ({formatDurationHuman(day.totalMinutes)})
                        </span>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                        {day.sessions.length} seans
                      </td>
                      <td style={{ width: 170 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div className="progress-track" style={{ flex: 1 }}>
                            <div className="progress-fill" style={{ width: `${pct}%` }} />
                          </div>
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.72rem',
                              color: 'var(--text-secondary)',
                              minWidth: 34,
                            }}
                          >
                            %{pct}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
