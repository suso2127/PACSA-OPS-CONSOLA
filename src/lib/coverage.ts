export type CoverageStatus = 'uncovered' | 'partial' | 'covered';

export interface PanamaTimeInfo {
  now: Date;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  currentMinutes: number;
  dayKey: 'dom' | 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab';
  ymd: string;
  formattedTime: string;
  formattedFullDate: string;
}

export function getPanamaNow(dateInput: Date = new Date()): PanamaTimeInfo {
  // America/Panama is permanently UTC-5 (no daylight saving time)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Panama',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'short',
  }).formatToParts(dateInput);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  const second = Number(map.second);

  const weekdayMap: Record<string, PanamaTimeInfo['dayKey']> = {
    Sun: 'dom',
    Mon: 'lun',
    Tue: 'mar',
    Wed: 'mie',
    Thu: 'jue',
    Fri: 'vie',
    Sat: 'sab',
  };
  const dayKey = weekdayMap[map.weekday] || 'lun';

  const formattedTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;

  const formattedFullDate = dateInput
    .toLocaleDateString('es-PA', {
      timeZone: 'America/Panama',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    .toUpperCase();

  return {
    now: dateInput,
    year,
    month,
    day,
    hour,
    minute,
    second,
    currentMinutes: hour * 60 + minute,
    dayKey,
    ymd: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    formattedTime,
    formattedFullDate,
  };
}

export function parseHoraInicioMinutes(horaInicio?: string | null): number | null {
  if (!horaInicio || typeof horaInicio !== 'string') return null;
  const trimmed = horaInicio.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function calculatePostCoverageStatus(params: {
  required: number;
  onSite: number;
  horaInicio?: string | null;
  toleranciaMin?: number | string | null;
  shiftHours?: string | null;
  currentMinutes: number;
}): CoverageStatus {
  const { required, onSite, horaInicio, toleranciaMin, shiftHours, currentMinutes } = params;

  // VERDE si los guardias activos son iguales o mayores a los requeridos
  if (required <= 0 || onSite >= required) {
    return 'covered';
  }

  // Faltan guardias (onSite < required)
  const startMinutes = parseHoraInicioMinutes(horaInicio);

  // Si el puesto no tiene horaInicio, mantener el comportamiento actual
  if (startMinutes === null) {
    return onSite === 0 ? 'uncovered' : 'partial';
  }

  const parsedTol =
    toleranciaMin !== undefined &&
    toleranciaMin !== null &&
    String(toleranciaMin).trim() !== '' &&
    !Number.isNaN(Number(toleranciaMin))
      ? Math.max(0, Number(toleranciaMin))
      : 30;

  const firstDeadline = startMinutes + parsedTol;

  // Si el puesto es de 24h con 2 elementos, el segundo guardia debe estar a horaInicio + 12 horas;
  // antes de esa hora su faltante se considera AMARILLO.
  const normalizedHours = String(shiftHours || '').trim().toLowerCase();
  const is24h = normalizedHours === '24h' || normalizedHours === '24';

  if (is24h && required === 2 && onSite === 1) {
    const secondGuardDeadline = startMinutes + 12 * 60;
    return currentMinutes < secondGuardDeadline ? 'partial' : 'uncovered';
  }

  // AMARILLO si la hora actual de America/Panama es anterior a horaInicio + toleranciaMin;
  // ROJO si esa hora ya pasó.
  return currentMinutes < firstDeadline ? 'partial' : 'uncovered';
}
