import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { CARDIO_PRESETS } from "@/lib/cardio";
import type { Exercise, ExerciseCategory, PaceUnit } from "@/lib/types";

const CREATE_NEW = "__create_new__";
const PRESET_PREFIX = "__preset__";

export function ExercisePicker({
  exercises,
  category,
  value,
  onChange,
  onCreate,
}: {
  exercises: Exercise[];
  category: ExerciseCategory;
  value: string;
  onChange: (id: string) => void;
  onCreate: (
    name: string,
    category: ExerciseCategory,
    paceUnit?: PaceUnit,
  ) => Promise<Exercise>;
}) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = exercises.filter((ex) => ex.category === category);

  // Cardio is a fixed pair rather than an open list. Matched on units, not
  // name, so a renamed Run doesn't bring a second one back.
  const isCardio = category === "Cardio";
  const missingPresets = isCardio
    ? CARDIO_PRESETS.filter(
        (p) => !filtered.some((ex) => ex.pace_unit === p.paceUnit),
      )
    : [];

  async function handlePreset(name: string) {
    const preset = CARDIO_PRESETS.find((p) => p.name === name);
    if (!preset) return;
    try {
      const exercise = await onCreate(preset.name, category, preset.paceUnit);
      onChange(exercise.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add exercise");
    }
  }

  async function handleCreate() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      const exercise = await onCreate(trimmed, category);
      onChange(exercise.id);
      setCreating(false);
      setNewName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add exercise");
    } finally {
      setSaving(false);
    }
  }

  if (creating) {
    return (
      // data-creating lets the form give this a full-width row: next to the
      // body-part button there's no room to see what you're typing on a phone.
      <div data-creating className="flex flex-col gap-1">
        <div className="flex flex-col gap-2">
          <Input
            className="h-11 text-base"
            aria-label="New exercise name"
            autoCapitalize="words"
            enterKeyHint="done"
            autoFocus
            placeholder={`New ${category.toLowerCase()} exercise name`}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleCreate();
              }
              if (e.key === "Escape") {
                setCreating(false);
                setNewName("");
              }
            }}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-11 px-4 text-base"
              onClick={() => {
                setCreating(false);
                setNewName("");
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="h-11 px-6 text-base"
              onClick={handleCreate}
              disabled={saving || !newName.trim()}
            >
              Add
            </Button>
          </div>
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    );
  }

  return (
    <Select
      value={value}
      onValueChange={(v) => {
        // Radix's hidden native select reports "" when the chosen exercise was
        // only just created and isn't in its option list yet.
        if (!v) return;
        if (v === CREATE_NEW) {
          setCreating(true);
          return;
        }
        if (v.startsWith(PRESET_PREFIX)) {
          handlePreset(v.slice(PRESET_PREFIX.length));
          return;
        }
        onChange(v);
      }}
    >
      <SelectTrigger className="h-11 w-full text-base">
        <SelectValue
          placeholder={
            isCardio ? "Run / Erg" : `Select ${category.toLowerCase()} exercise`
          }
        />
      </SelectTrigger>
      <SelectContent>
        {filtered.map((ex) => (
          <SelectItem key={ex.id} value={ex.id}>
            {ex.name}
          </SelectItem>
        ))}
        {missingPresets.map((p) => (
          <SelectItem key={p.name} value={PRESET_PREFIX + p.name}>
            {p.name}
          </SelectItem>
        ))}
        {!isCardio && (
          <>
            {filtered.length > 0 && <SelectSeparator />}
            <SelectItem value={CREATE_NEW}>
              + Add new {category.toLowerCase()} exercise
            </SelectItem>
          </>
        )}
      </SelectContent>
    </Select>
  );
}
