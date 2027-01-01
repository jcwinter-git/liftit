import { useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteExercise,
  fetchExercises,
  fetchExerciseUsage,
  renameExercise,
} from "@/lib/api/workouts";
import { CATEGORY_STYLE } from "@/components/body-part-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EXERCISE_CATEGORIES, type Exercise } from "@/lib/types";

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export default function ExercisesPage() {
  const [exercises, setExercises] = useState<Exercise[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Exercise | null>(null);

  useEffect(() => {
    fetchExercises()
      .then(setExercises)
      .catch((err) => setError(errorMessage(err, "Failed to load exercises")));
  }, []);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!exercises) return null;

  const groups = EXERCISE_CATEGORIES.map((category) => ({
    category,
    items: exercises
      .filter((e) => e.category === category)
      .sort((a, b) => a.name.localeCompare(b.name)),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="flex flex-col gap-6 py-2">
      <h1 className="text-2xl font-semibold">Edit exercises</h1>

      {groups.length === 0 && (
        <p className="text-sm text-muted-foreground">No exercises yet.</p>
      )}

      {groups.map(({ category, items }) => {
        const { icon: Icon, className } = CATEGORY_STYLE[category];
        return (
          <section key={category} className="flex flex-col gap-1">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <span className={`rounded-md p-1 ${className}`}>
                <Icon className="size-4" />
              </span>
              {category}
            </h2>
            <ul className="flex flex-col divide-y">
              {items.map((exercise) => (
                <li key={exercise.id} className="py-1">
                  {editingId === exercise.id ? (
                    <RenameForm
                      exercise={exercise}
                      onCancel={() => setEditingId(null)}
                      onRenamed={(name) => {
                        setExercises((prev) =>
                          (prev ?? []).map((e) =>
                            e.id === exercise.id ? { ...e, name } : e,
                          ),
                        );
                        setEditingId(null);
                      }}
                    />
                  ) : (
                    <div className="flex items-center">
                      <span className="min-w-0 flex-1 truncate text-base">
                        {exercise.name}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={`Rename ${exercise.name}`}
                        className="size-11 text-muted-foreground"
                        onClick={() => setEditingId(exercise.id)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={`Delete ${exercise.name}`}
                        className="size-11 text-muted-foreground"
                        onClick={() => setDeleting(exercise)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {deleting && (
        <DeleteDialog
          exercise={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setExercises((prev) =>
              (prev ?? []).filter((e) => e.id !== deleting.id),
            );
            setDeleting(null);
            toast.success(`${deleting.name} deleted.`);
          }}
        />
      )}
    </div>
  );
}

function RenameForm({
  exercise,
  onCancel,
  onRenamed,
}: {
  exercise: Exercise;
  onCancel: () => void;
  onRenamed: (name: string) => void;
}) {
  const [name, setName] = useState(exercise.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (trimmed === exercise.name) {
      onCancel();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await renameExercise(exercise.id, trimmed);
      onRenamed(trimmed);
    } catch (err) {
      setError(errorMessage(err, "Failed to rename exercise"));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 py-2">
      <Input
        autoFocus
        aria-label={`New name for ${exercise.name}`}
        aria-invalid={error ? true : undefined}
        autoCapitalize="words"
        enterKeyHint="done"
        className="h-11 text-base"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          className="h-11 px-4 text-base"
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          className="h-11 px-6 text-base"
          disabled={saving || !name.trim()}
        >
          {saving ? "Saving..." : "Save"}
        </Button>
      </div>
    </form>
  );
}

function DeleteDialog({
  exercise,
  onClose,
  onDeleted,
}: {
  exercise: Exercise;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [usage, setUsage] = useState<{ sets: number; workouts: number } | null>(
    null,
  );
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // The warning stands on its own if the count doesn't arrive.
    fetchExerciseUsage(exercise.id)
      .then((u) => !cancelled && setUsage(u))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [exercise.id]);

  async function handleDelete() {
    setPending(true);
    try {
      await deleteExercise(exercise.id);
      onDeleted();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete exercise"));
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="pr-10 leading-snug">
            Delete {exercise.name}?
          </DialogTitle>
          <DialogDescription className="text-base">
            This deletes all data from this exercise
            {usage &&
              (usage.sets > 0
                ? `: ${plural(usage.sets, "set")} across ${plural(usage.workouts, "workout")}`
                : " (nothing logged yet)")}
            . It can't be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="destructive"
            className="h-12 text-base"
            disabled={pending}
            onClick={handleDelete}
          >
            {pending ? "Deleting..." : "Delete exercise and all its data"}
          </Button>
          <Button
            type="button"
            // Otherwise the dialog focuses the red button first.
            autoFocus
            variant="outline"
            className="h-12 text-base"
            disabled={pending}
            onClick={onClose}
          >
            Keep it
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
