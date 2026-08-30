export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface DayNightState {
  phase: DayPhase;
  localHour: number;
  localTimeLabel: string;
  daylight: number;
}

function smoothStep(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

// Uses the map longitude to approximate its civil time zone. This stays deterministic
// offline and follows the location being explored instead of the device time zone.
export function getDayNightState(longitude: number, now = new Date()): DayNightState {
  const utcOffsetHours = Math.max(-12, Math.min(14, Math.round(longitude / 15)));
  const localDate = new Date(now.getTime() + utcOffsetHours * 60 * 60 * 1000);
  const localHour =
    localDate.getUTCHours() +
    localDate.getUTCMinutes() / 60 +
    localDate.getUTCSeconds() / 3600;

  let phase: DayPhase;
  let daylight: number;
  if (localHour >= 5.5 && localHour < 7) {
    phase = 'dawn';
    daylight = 0.16 + smoothStep((localHour - 5.5) / 1.5) * 0.84;
  } else if (localHour >= 7 && localHour < 17.5) {
    phase = 'day';
    daylight = 1;
  } else if (localHour >= 17.5 && localHour < 19) {
    phase = 'dusk';
    daylight = 1 - smoothStep((localHour - 17.5) / 1.5) * 0.84;
  } else {
    phase = 'night';
    daylight = 0.16;
  }

  const hours = String(localDate.getUTCHours()).padStart(2, '0');
  const minutes = String(localDate.getUTCMinutes()).padStart(2, '0');
  return { phase, localHour, localTimeLabel: `${hours}:${minutes}`, daylight };
}
