export interface TimeParts {
  hours: string | null;
  mins: string;
  secs: string;
  formatted: string;
}

export function splitTimeParts(totalSeconds: number): TimeParts {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;

  const mins = String(m).padStart(2, '0');
  const secs = String(s).padStart(2, '0');

  if (h > 0) {
    const hours = String(h).padStart(2, '0');
    return {
      hours,
      mins,
      secs,
      formatted: `${hours}:${mins}:${secs}`,
    };
  }

  return {
    hours: null,
    mins,
    secs,
    formatted: `${mins}:${secs}`,
  };
}
