import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchExercise, fetchExerciseSets } from "@/lib/api/workouts";
import { VolumeChart } from "@/components/volume-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDistance, formatPaceWithUnit } from "@/lib/cardio";
import {
  groupSetsByWorkout,
  measureFor,
  valueIn,
  type WorkoutVolume,
} from "@/lib/volume";
import type { Exercise } from "@/lib/types";

const MEASURE_LABEL = {
  distance: { title: "Distance over time", column: "Distance" },
  volume: { title: "Volume over time (weight × reps)", column: "Volume" },
  reps: { title: "Total reps over time", column: "Total reps" },
};

export default function ExerciseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [exercise, setExercise] = useState<Exercise | null | undefined>(undefined);
  const [entries, setEntries] = useState<WorkoutVolume[]>([]);

  useEffect(() => {
    if (!id) return;
    fetchExercise(id).then(setExercise);
    fetchExerciseSets(id).then((sets) => setEntries(groupSetsByWorkout(sets)));
  }, [id]);

  if (exercise === undefined) return null;
  if (exercise === null) {
    return <p className="text-sm text-muted-foreground">Exercise not found.</p>;
  }

  const measure = measureFor(entries);
  const isCardio = measure === "distance";
  const label = MEASURE_LABEL[measure];

  const chartData = entries.map((e) => ({
    label: new Date(e.date + "T00:00:00").toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    }),
    value: valueIn(e, measure),
  }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link to="/history" className="text-sm text-muted-foreground hover:underline">
          ← History
        </Link>
        <h1 className="text-2xl font-semibold">{exercise.name}</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {label.title}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {chartData.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No sets logged for this exercise yet.
            </p>
          ) : (
            <VolumeChart data={chartData} label={label.column} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">History</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">{label.column}</TableHead>
                {isCardio && <TableHead className="text-right">Pace</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...entries].reverse().map((e) => (
                <TableRow key={e.date}>
                  <TableCell>
                    {new Date(e.date + "T00:00:00").toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </TableCell>
                  <TableCell className="text-right">
                    {isCardio
                      ? formatDistance(e.distance, exercise.pace_unit)
                      : valueIn(e, measure)}
                  </TableCell>
                  {isCardio && (
                    <TableCell className="text-right">
                      {e.avgPace != null &&
                        formatPaceWithUnit(e.avgPace, exercise.pace_unit)}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
