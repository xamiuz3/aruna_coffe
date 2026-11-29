// src/lib/time.ts
// Helper Zona Waktu WITA (Asia/Makassar, UTC+8) untuk seluruh sistem Aruna Cafe

const WITA_OFFSET_MS = 8 * 60 * 60 * 1000;

export function getWitaDateStr(dateInput?: string | number | Date, offsetDays = 0): string {
  const baseMs = (dateInput ? new Date(dateInput).getTime() : Date.now()) + offsetDays * 24 * 60 * 60 * 1000;
  if (isNaN(baseMs)) return '';
  return new Date(baseMs + WITA_OFFSET_MS).toISOString().split('T')[0];
}

export function getWitaHour(dateInput?: string | number | Date): number {
  const baseMs = dateInput ? new Date(dateInput).getTime() : Date.now();
  if (isNaN(baseMs)) return 0;
  return new Date(baseMs + WITA_OFFSET_MS).getUTCHours();
}

export function getWitaShift(dateInput?: string | number | Date): 'Shift Pagi' | 'Shift Malam' {
  const h = getWitaHour(dateInput);
  return h >= 8 && h < 17 ? 'Shift Pagi' : 'Shift Malam';
}

export function isWitaToday(dateInput?: string | number | Date): boolean {
  if (!dateInput) return false;
  const dStr = getWitaDateStr(dateInput);
  if (!dStr) return false;
  return dStr === getWitaDateStr();
}

export function formatWitaTime(dateInput?: string | number | Date): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Makassar',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
