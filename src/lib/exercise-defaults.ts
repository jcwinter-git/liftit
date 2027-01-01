import type { Exercise, ExerciseCategory } from "@/lib/types";
import type { ExerciseStats } from "@/lib/volume";

const DEFAULT_EXERCISE_NAME: Partial<Record<ExerciseCategory, string>> = {
  Arms: "Bicep Curls",
  Back: "Pull ups",
  Chest: "Dumbbell Bench",
  Shoulders: "Military press",
  Legs: "Cossacks",
  Abs: "Leg Raises",
};

// Most recently trained first; anything never logged goes last. Ties keep the
// alphabetical order the list arrives in.
export function sortByRecency(
  exercises: Exercise[],
  stats: Record<string, ExerciseStats>,
): Exercise[] {
  const lastUsed = (e: Exercise) => stats[e.id]?.prev?.date ?? "";
  return [...exercises].sort((a, b) => lastUsed(b).localeCompare(lastUsed(a)));
}

// Matched case-insensitively so a capitalisation tweak to an exercise name
// doesn't silently drop its default. If the usual exercise has been renamed or
// deleted, falls back to the first in the list, which is sorted by recency.
export function defaultExerciseId(
  category: ExerciseCategory,
  exercises: Exercise[],
): string {
  if (category === "Other") return "";
  const name = DEFAULT_EXERCISE_NAME[category]?.toLowerCase();
  const inCategory = exercises.filter((e) => e.category === category);
  const match = inCategory.find((e) => e.name.toLowerCase() === name);
  return (match ?? inCategory[0])?.id ?? "";
}
