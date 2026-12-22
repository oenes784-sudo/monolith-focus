import React, { useState } from 'react';
import {
  Clock,
  Maximize2,
  Minus,
  Plus,
  ShieldAlert,
  Sliders,
  Volume2,
} from 'lucide-react';
import { FullscreenClockStyle, FullscreenTheme, TimerSettings } from '../types';

interface SettingsViewProps {
  settings: TimerSettings;
  onUpdate: (partial: Partial<TimerSettings>) => void;
  onClearHistory: () => void;
}

function NumberStepper({
  value,
  min,
  max,
  step = 1,
  suffix = 'dk',
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="num-stepper">
      <button
        type="button"
        className="stepper-btn"
        onClick={() => onChange(Math.max(min, value - step))}
        aria-label="Azalt"
      >
        <Minus size={14} />
      </button>
      <span className="stepper-val">
        {value} {suffix}
      </span>
      <button
        type="button"
        className="stepper-btn"
        onClick={() => onChange(Math.min(max, value + step))}
        aria-label="Artır"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`toggle-switch ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-knob" />
    </button>
  );
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdate,
  onClearHistory,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="settings-grid">
      {/* Timer Durations */}
      <section className="panel">
        <div className="panel-header">
          <span className="panel-title">
            <Clock size={14} /> Pomodoro Süreleri
          </span>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Odaklanma Süresi</div>
            <div className="setting-desc">Varsayılan derin çalışma seansı</div>
          </div>
          <NumberStepper
            value={settings.focusMinutes}
            min={1}
            max={180}
            step={5}
            onChange={(val) => onUpdate({ focusMinutes: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Kısa Mola</div>
            <div className="setting-desc">Her odaklanma seansı sonrası dinlenme</div>
          </div>
          <NumberStepper
            value={settings.shortBreakMinutes}
            min={1}
            max={30}
            step={1}
            onChange={(val) => onUpdate({ shortBreakMinutes: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Uzun Mola</div>
            <div className="setting-desc">Tam döngü tamamlandığında dinlenme</div>
          </div>
          <NumberStepper
            value={settings.longBreakMinutes}
            min={5}
            max={60}
            step={5}
            onChange={(val) => onUpdate({ longBreakMinutes: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Uzun Mola Aralığı</div>
            <div className="setting-desc">Kaç odak seansında bir uzun mola verilsin</div>
          </div>
          <NumberStepper
            value={settings.sessionsUntilLongBreak}
            min={2}
            max={8}
            step={1}
            suffix="seans"
            onChange={(val) => onUpdate({ sessionsUntilLongBreak: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Günlük Odak Hedefi</div>
            <div className="setting-desc">İstatistik ve takvim yoğunluğu için hedef</div>
          </div>
          <NumberStepper
            value={settings.dailyGoalMinutes}
            min={15}
            max={600}
            step={15}
            onChange={(val) => onUpdate({ dailyGoalMinutes: val })}
          />
        </div>
      </section>

      {/* Fullscreen Clock & Audio Preferences */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <section className="panel">
          <div className="panel-header">
            <span className="panel-title">
              <Maximize2 size={14} /> Tam Ekran Siyah-Beyaz Saat
            </span>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Varsayılan Saat Tasarımı</div>
              <div className="setting-desc">Tam ekran modundaki monokrom saat stili</div>
            </div>
            <div className="nav-pills">
              {(
                [
                  { id: 'flip', label: 'Flip' },
                  { id: 'dial', label: 'Kadran' },
                  { id: 'minimal', label: 'Minimal' },
                ] as { id: FullscreenClockStyle; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`nav-pill ${settings.fullscreenClockStyle === opt.id ? 'active' : ''}`}
                  style={{ padding: '6px 12px', fontSize: '0.74rem' }}
                  onClick={() => onUpdate({ fullscreenClockStyle: opt.id })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Siyah-Beyaz Kontrast</div>
              <div className="setting-desc">Saf siyah üzerine beyaz veya beyaz üzerine siyah</div>
            </div>
            <div className="nav-pills">
              {(
                [
                  { id: 'dark', label: 'Siyah' },
                  { id: 'light', label: 'Beyaz' },
                ] as { id: FullscreenTheme; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`nav-pill ${settings.fullscreenTheme === opt.id ? 'active' : ''}`}
                  style={{ padding: '6px 12px', fontSize: '0.74rem' }}
                  onClick={() => onUpdate({ fullscreenTheme: opt.id })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <span className="panel-title">
              <Sliders size={14} /> Akış & Ses
            </span>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Molaları Otomatik Başlat</div>
              <div className="setting-desc">Odak bitince mola sayacı otomatik başlar</div>
            </div>
            <ToggleSwitch
              checked={settings.autoStartBreaks}
              onChange={(val) => onUpdate({ autoStartBreaks: val })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Odaklanmayı Otomatik Başlat</div>
              <div className="setting-desc">Mola bitince yeni odak seansı otomatik başlar</div>
            </div>
            <ToggleSwitch
              checked={settings.autoStartFocus}
              onChange={(val) => onUpdate({ autoStartFocus: val })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Volume2 size={14} /> Tamamlanma Çanı
              </div>
              <div className="setting-desc">Seans bittiğinde yumuşak harmonik ses çalar</div>
            </div>
            <ToggleSwitch
              checked={settings.soundEnabled}
              onChange={(val) => onUpdate({ soundEnabled: val })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Mekanik Saat Tıkırtısı</div>
              <div className="setting-desc">Odaklanırken her saniye çok hafif kronometre tıkırtısı</div>
            </div>
            <ToggleSwitch
              checked={settings.tickSoundEnabled}
              onChange={(val) => onUpdate({ tickSoundEnabled: val })}
            />
          </div>

          <div className="setting-row" style={{ marginTop: 6 }}>
            <div>
              <div className="setting-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <ShieldAlert size={14} /> İstatistik Verileri
              </div>
              <div className="setting-desc">Tüm kayıtlı tarih ve odak dakikalarını sıfırla</div>
            </div>
            {!confirmClear ? (
              <button
                type="button"
                className="cal-today-btn"
                onClick={() => setConfirmClear(true)}
              >
                Geçmişi Temizle
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="cal-today-btn"
                  onClick={() => setConfirmClear(false)}
                >
                  İptal
                </button>
                <button
                  type="button"
                  className="btn-small-white"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                >
                  Onayla
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
