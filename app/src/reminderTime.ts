export function clock(hour: number, minute: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}

export function shift(hour: number, minute: number, byMinutes: number): { hour: number; minute: number } {
  const total = (hour * 60 + minute + byMinutes + 1440) % 1440;
  return { hour: Math.floor(total / 60), minute: total % 60 };
}
