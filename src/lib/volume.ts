import { formatDistance } from "@/lib/cardio";
import type { PaceUnit } from "@/lib/types";

export type SetLike = {
  weight: number | null;
  reps: number;
  distance: number | null;
  pace_seconds: number | null;
  workout: { id: string; date: string } | null;
};

export type WorkoutVolume = {
  date: string;
  volume: number;
  totalReps: number;
  weighted: boolean;
  maxWeight: number | null;
  distance: number;
  // Averaged over distance, so a long steady piece outweighs a short sprint.
  avgPace: number | null;
};

// What an exercise is measured in: distance for cardio, weight x reps for
// loaded work, plain reps for bodyweight.
export type Measure = "distance" | "volume" | "reps";

export function measureFor(entries: WorkoutVolume[]): Measure {
  if (entries.some((e) => e.distance > 0)) return "distance";
  return entries.some((e) => e.weighted) ? "volume" : "reps";
}

export function valueIn(entry: WorkoutVolume, measure: Measure): number {
  if (measure === "distance") return entry.distance;
  return measure === "volume" ? entry.volume : entry.totalReps;
}

// Groups an exercise's sets into one entry per workout, oldest first.
export function groupSetsByWorkout(sets: SetLike[]): WorkoutVolume[] {
  const byWorkout = new Map<string, WorkoutVolume>();

  for (const s of sets) {
    if (!s.workout) continue;
    const entry = byWorkout.get(s.workout.id) ?? {
      date: s.workout.date,
      volume: 0,
      totalReps: 0,
      weighted: false,
      maxWeight: null,
      distance: 0,
      avgPace: null,
    };
    entry.totalReps += s.reps;
    if (s.weight != null) {
      entry.weighted = true;
      entry.volume += s.weight * s.reps;
      entry.maxWeight = Math.max(entry.maxWeight ?? 0, s.weight);
    }
    if (s.distance != null && s.pace_seconds != null) {
      const total = entry.distance + s.distance;
      entry.avgPace =
        ((entry.avgPace ?? 0) * entry.distance + s.pace_seconds * s.distance) /
        total;
      entry.distance = total;
    }
    byWorkout.set(s.workout.id, entry);
  }

  return Array.from(byWorkout.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

export type ExerciseStats = {
  prev: WorkoutVolume | null;
  max: WorkoutVolume | null;
  weighted: boolean;
};

export function statsFromWorkouts(entries: WorkoutVolume[]): ExerciseStats {
  if (entries.length === 0) return { prev: null, max: null, weighted: false };

  const weighted = entries.some((e) => e.weighted);
  const measure = measureFor(entries);
  const score = (e: WorkoutVolume) => valueIn(e, measure);

  return {
    prev: entries[entries.length - 1],
    max: entries.reduce((best, e) => (score(e) > score(best) ? e : best)),
    weighted,
  };
}

export function formatMeasure(
  value: number,
  measure: Measure,
  paceUnit: PaceUnit | null = null,
): string {
  if (measure === "distance") return formatDistance(value, paceUnit);
  return `${Math.round(value)} ${measure === "volume" ? "lbs" : "reps"}`;
}
