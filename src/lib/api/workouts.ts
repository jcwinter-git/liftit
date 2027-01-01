import { supabase } from "@/lib/supabase";
import { cardioMinutes } from "@/lib/cardio";
import type {
  Exercise,
  ExerciseCategory,
  PaceUnit,
  SaveWorkoutInput,
  WorkoutBlockInput,
} from "@/lib/types";
import {
  groupSetsByWorkout,
  statsFromWorkouts,
  type ExerciseStats,
  type SetLike,
  type WorkoutVolume,
} from "@/lib/volume";

export async function fetchExercises(): Promise<Exercise[]> {
  const { data, error } = await supabase
    .from("exercises")
    .select("id, name, category, pace_unit")
    .order("name");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createExercise(
  name: string,
  category: ExerciseCategory,
  paceUnit: PaceUnit | null = null,
): Promise<Exercise> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Exercise name is required");

  const { data, error } = await supabase
    .from("exercises")
    .upsert(
      { name: trimmed, category, pace_unit: paceUnit },
      { onConflict: "user_id,name" },
    )
    .select("id, name, category, pace_unit")
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function renameExercise(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Exercise name is required");

  const { error } = await supabase
    .from("exercises")
    .update({ name: trimmed })
    .eq("id", id)
    .select("id")
    .single();
  // 23505: unique violation on (user_id, name)
  if (error?.code === "23505") {
    throw new Error(`You already have an exercise called "${trimmed}"`);
  }
  if (error) throw new Error(error.message);
}

// The database cascades this to every set logged for the exercise.
export async function deleteExercise(id: string): Promise<void> {
  const { error } = await supabase.from("exercises").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// How much would be lost by deleting an exercise.
export async function fetchExerciseUsage(
  id: string,
): Promise<{ sets: number; workouts: number }> {
  const { data, error } = await supabase
    .from("sets")
    .select("workout_id")
    .eq("exercise_id", id);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  return {
    sets: rows.length,
    workouts: new Set(rows.map((r) => r.workout_id as string)).size,
  };
}

function toSetRows(workoutId: string, blocks: WorkoutBlockInput[]) {
  return blocks.flatMap((block, blockIdx) =>
    block.sets.map((set, setIdx) => ({
      workout_id: workoutId,
      exercise_id: block.exerciseId,
      weight: set.weight,
      reps: set.reps,
      distance: set.distance,
      pace_seconds: set.pace_seconds,
      set_order: blockIdx * 1000 + setIdx,
    })),
  );
}

export async function saveWorkout(input: SaveWorkoutInput): Promise<string> {
  if (!input.date) throw new Error("Date is required");
  const validBlocks = input.blocks.filter(
    (b) => b.exerciseId && b.sets.length > 0,
  );
  if (validBlocks.length === 0) {
    throw new Error("Add at least one exercise with a set");
  }

  const { data: workout, error: workoutError } = await supabase
    .from("workouts")
    .insert({ date: input.date, notes: input.notes?.trim() || null })
    .select("id")
    .single();

  if (workoutError) throw new Error(workoutError.message);

  const setRows = toSetRows(workout.id, validBlocks);

  const { error: setsError } = await supabase.from("sets").insert(setRows);
  if (setsError) throw new Error(setsError.message);

  return workout.id;
}

export async function deleteWorkout(id: string): Promise<void> {
  const { error } = await supabase.from("workouts").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export type WorkoutListItem = {
  id: string;
  date: string;
  notes: string | null;
  sets: { exercise: { name: string } | null }[];
};

export async function fetchWorkouts(): Promise<WorkoutListItem[]> {
  const { data, error } = await supabase
    .from("workouts")
    .select("id, date, notes, sets(exercise:exercises(name))")
    .order("date", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as unknown as WorkoutListItem[]) ?? [];
}

export type WorkoutSetRow = {
  id: string;
  weight: number | null;
  reps: number;
  distance: number | null;
  pace_seconds: number | null;
  set_order: number;
  exercise: Exercise | null;
};

export type WorkoutDetail = {
  id: string;
  date: string;
  notes: string | null;
  sets: WorkoutSetRow[];
};

export async function fetchWorkout(id: string): Promise<WorkoutDetail | null> {
  const { data, error } = await supabase
    .from("workouts")
    .select(
      "id, date, notes, sets(id, weight, reps, distance, pace_seconds, set_order, exercise:exercises(id, name, category, pace_unit))",
    )
    .eq("id", id)
    .single();
  if (error) return null;
  return data as unknown as WorkoutDetail;
}

// Replaces a workout's sets. New rows go in before the old ones come out, so a
// failure part-way leaves duplicates (recoverable) rather than losing sets.
export async function updateWorkout(
  id: string,
  input: SaveWorkoutInput,
): Promise<void> {
  if (!input.date) throw new Error("Date is required");
  const validBlocks = input.blocks.filter(
    (b) => b.exerciseId && b.sets.length > 0,
  );
  if (validBlocks.length === 0) {
    throw new Error("Add at least one exercise with a set");
  }

  const { data: existing, error: existingError } = await supabase
    .from("sets")
    .select("id")
    .eq("workout_id", id);
  if (existingError) throw new Error(existingError.message);

  const { error: workoutError } = await supabase
    .from("workouts")
    .update({ date: input.date, notes: input.notes?.trim() || null })
    .eq("id", id);
  if (workoutError) throw new Error(workoutError.message);

  const setRows = toSetRows(id, validBlocks);

  const { error: insertError } = await supabase.from("sets").insert(setRows);
  if (insertError) throw new Error(insertError.message);

  const oldIds = (existing ?? []).map((s) => s.id as string);
  if (oldIds.length > 0) {
    const { error: deleteError } = await supabase
      .from("sets")
      .delete()
      .in("id", oldIds);
    if (deleteError) throw new Error(deleteError.message);
  }
}

// A minute of cardio shades the activity grid like this many lbs lifted, so a
// half-hour run lands in the same range as a typical lifting session.
const CARDIO_LOAD_PER_MINUTE = 100;

// Per-day training load for the activity grid: weighted volume, raw reps for
// bodyweight sets, and time spent for cardio, keyed by workout date.
export async function fetchDailyLoad(): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("sets")
    .select(
      "weight, reps, distance, pace_seconds, exercise:exercises(pace_unit), workout:workouts(date)",
    );
  if (error) throw new Error(error.message);

  const rows =
    (data as unknown as {
      weight: number | null;
      reps: number;
      distance: number | null;
      pace_seconds: number | null;
      exercise: { pace_unit: PaceUnit | null } | null;
      workout: { date: string } | null;
    }[]) ?? [];

  const byDate: Record<string, number> = {};
  for (const row of rows) {
    if (!row.workout) continue;
    let load = row.weight != null ? row.weight * row.reps : row.reps;
    if (row.distance != null && row.pace_seconds != null) {
      load =
        CARDIO_LOAD_PER_MINUTE *
        cardioMinutes(
          row.distance,
          row.pace_seconds,
          row.exercise?.pace_unit ?? null,
        );
    }
    byDate[row.workout.date] = (byDate[row.workout.date] ?? 0) + load;
  }
  return byDate;
}

export async function fetchWorkoutDates(): Promise<string[]> {
  const { data, error } = await supabase
    .from("workouts")
    .select("date")
    .order("date", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((w) => w.date as string);
}

export async function fetchExercise(id: string): Promise<Exercise | null> {
  const { data, error } = await supabase
    .from("exercises")
    .select("id, name, category, pace_unit")
    .eq("id", id)
    .single();
  if (error) return null;
  return data;
}

export type ExerciseSetRow = SetLike & { id: string };

export async function fetchExerciseSets(id: string): Promise<ExerciseSetRow[]> {
  const { data, error } = await supabase
    .from("sets")
    .select("id, weight, reps, distance, pace_seconds, workout:workouts(id, date)")
    .eq("exercise_id", id);
  if (error) throw new Error(error.message);
  return (data as unknown as ExerciseSetRow[]) ?? [];
}

// Previous and best-ever single-workout volume for every exercise, in one
// query, so the new-workout form can show history without a request per block.
export async function fetchExerciseVolumeStats(): Promise<
  Record<string, ExerciseStats>
> {
  const { data, error } = await supabase
    .from("sets")
    .select(
      "exercise_id, weight, reps, distance, pace_seconds, workout:workouts(id, date)",
    );
  if (error) throw new Error(error.message);

  const rows = (data as unknown as (SetLike & { exercise_id: string })[]) ?? [];

  const byExercise = new Map<string, SetLike[]>();
  for (const row of rows) {
    const list = byExercise.get(row.exercise_id);
    if (list) list.push(row);
    else byExercise.set(row.exercise_id, [row]);
  }

  const stats: Record<string, ExerciseStats> = {};
  for (const [exerciseId, sets] of byExercise) {
    stats[exerciseId] = statsFromWorkouts(groupSetsByWorkout(sets));
  }
  return stats;
}

export type ExerciseHistory = {
  exercise: Exercise;
  entries: WorkoutVolume[];
  workoutCount: number;
};

// Every exercise's per-workout history in one query, ordered by how often the
// exercise shows up so the charts can lead with what's actually trained most.
export async function fetchExerciseHistories(): Promise<ExerciseHistory[]> {
  const { data, error } = await supabase
    .from("sets")
    .select(
      "weight, reps, distance, pace_seconds, exercise:exercises(id, name, category, pace_unit), workout:workouts(id, date)",
    );
  if (error) throw new Error(error.message);

  const rows =
    (data as unknown as (SetLike & { exercise: Exercise | null })[]) ?? [];

  const byExercise = new Map<string, { exercise: Exercise; sets: SetLike[] }>();
  for (const row of rows) {
    if (!row.exercise) continue;
    const found = byExercise.get(row.exercise.id);
    if (found) found.sets.push(row);
    else byExercise.set(row.exercise.id, { exercise: row.exercise, sets: [row] });
  }

  return Array.from(byExercise.values())
    .map(({ exercise, sets }) => {
      const entries = groupSetsByWorkout(sets);
      return { exercise, entries, workoutCount: entries.length };
    })
    .sort(
      (a, b) =>
        b.workoutCount - a.workoutCount ||
        a.exercise.name.localeCompare(b.exercise.name),
    );
}
