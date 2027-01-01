import type { PaceUnit } from "@/lib/types";

// The cardio options on offer. They're created in the database the first time
// they're picked, so every account has them without any seeding.
export const CARDIO_PRESETS: { name: string; paceUnit: PaceUnit }[] = [
  { name: "Run", paceUnit: "mile" },
  { name: "Erg", paceUnit: "500m" },
];

const DISTANCE_LABEL: Record<PaceUnit, string> = { mile: "mi", "500m": "m" };
const PACE_LABEL: Record<PaceUnit, string> = { mile: "/mi", "500m": "/500m" };
const PACE_UNIT_DISTANCE: Record<PaceUnit, number> = { mile: 1, "500m": 500 };

export function formatDistance(distance: number, unit: PaceUnit | null): string {
  const rounded = Math.round(distance * 100) / 100;
  return unit ? `${rounded} ${DISTANCE_LABEL[unit]}` : String(rounded);
}

// 510 -> "8:30"
export function formatPace(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function formatPaceWithUnit(seconds: number, unit: PaceUnit | null): string {
  return `${formatPace(seconds)}${unit ? ` ${PACE_LABEL[unit]}` : ""}`;
}

// The phone number pad has no colon, so it's filled in as you type:
// "8" -> "8", "83" -> "83", "830" -> "8:30", "1030" -> "10:30".
export function maskPace(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2
    ? `${digits.slice(0, -2)}:${digits.slice(-2)}`
    : digits;
}

// A bare "8" means 8:00. Returns null for anything that isn't a real pace.
export function parsePace(text: string): number | null {
  const match = /^(\d{1,2})(?::([0-5]\d))?$/.exec(text.trim());
  if (!match) return null;
  const seconds = Number(match[1]) * 60 + Number(match[2] ?? 0);
  return seconds > 0 ? seconds : null;
}

export function cardioMinutes(
  distance: number,
  paceSeconds: number,
  unit: PaceUnit | null,
): number {
  return ((distance / PACE_UNIT_DISTANCE[unit ?? "mile"]) * paceSeconds) / 60;
}
