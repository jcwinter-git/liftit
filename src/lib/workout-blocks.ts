import type { WorkoutDetail } from "@/lib/api/workouts";
import { formatPace } from "@/lib/cardio";
import type { ExerciseCategory } from "@/lib/types";

export type SetField = "weight" | "reps" | "distance" | "pace";

export type SetRow = { localId: string } & Record<SetField, string>;

export type Block = {
  localId: string;
  category: ExerciseCategory | null;
  exerciseId: string;
  sets: SetRow[];
};

export function uid(): string {
  return crypto.randomUUID();
}

export function emptySet(): SetRow {
  return { localId: uid(), weight: "", reps: "", distance: "", pace: "" };
}

export function hasInput(set: SetRow): boolean {
  return [set.weight, set.reps, set.distance, set.pace].some(
    (v) => v.trim() !== "",
  );
}

export function emptyBlock(): Block {
  return { localId: uid(), category: null, exerciseId: "", sets: [emptySet()] };
}

// Turns a saved workout back into editable form blocks, one per exercise,
// preserving the order the sets were logged in.
export function blocksFromWorkout(detail: WorkoutDetail): Block[] {
  const ordered = [...detail.sets].sort((a, b) => a.set_order - b.set_order);
  const byExercise = new Map<string, Block>();

  for (const set of ordered) {
    if (!set.exercise) continue;
    let block = byExercise.get(set.exercise.id);
    if (!block) {
      block = {
        localId: uid(),
        category: set.exercise.category,
        exerciseId: set.exercise.id,
        sets: [],
      };
      byExercise.set(set.exercise.id, block);
    }
    block.sets.push({
      localId: uid(),
      weight: set.weight == null ? "" : String(set.weight),
      // Cardio sets carry a placeholder 0 for reps.
      reps: set.distance == null ? String(set.reps) : "",
      distance: set.distance == null ? "" : String(set.distance),
      pace: set.pace_seconds == null ? "" : formatPace(set.pace_seconds),
    });
  }

  const blocks = Array.from(byExercise.values());
  return blocks.length > 0 ? blocks : [emptyBlock()];
}
