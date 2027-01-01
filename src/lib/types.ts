export const EXERCISE_CATEGORIES = [
  "Arms",
  "Back",
  "Chest",
  "Legs",
  "Shoulders",
  "Abs",
  "Cardio",
  "Other",
] as const;

export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];

// What a cardio exercise's pace is measured per; null for everything else.
export type PaceUnit = "mile" | "500m";

export type Exercise = {
  id: string;
  name: string;
  category: ExerciseCategory;
  pace_unit: PaceUnit | null;
};

export type SetInput = {
  weight: number | null;
  reps: number;
  distance: number | null;
  pace_seconds: number | null;
};

export type WorkoutBlockInput = {
  exerciseId: string;
  sets: SetInput[];
};

export type SaveWorkoutInput = {
  date: string;
  notes?: string;
  blocks: WorkoutBlockInput[];
};
