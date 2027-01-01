-- Adds Cardio (distance + pace instead of weight + reps) and lets an exercise
-- be deleted along with everything logged for it.
--
-- Run this BEFORE deploying the app version that goes with it: the new code
-- reads these columns. The old version keeps working after it has run.
-- Safe to re-run. Nothing already logged is changed.

begin;

-- 1. Cardio as a body part.
alter table exercises drop constraint if exists exercises_category_check;
alter table exercises add constraint exercises_category_check
  check (category in ('Arms', 'Back', 'Chest', 'Legs', 'Shoulders', 'Abs', 'Cardio', 'Other'));

-- What a cardio exercise's pace is measured per. Kept on the exercise rather
-- than inferred from its name, so renaming "Erg" doesn't change its units.
-- Run and Erg themselves are created by the app the first time they're picked.
alter table exercises add column if not exists pace_unit text;
alter table exercises drop constraint if exists exercises_pace_unit_check;
alter table exercises add constraint exercises_pace_unit_check
  check (pace_unit in ('mile', '500m'));

-- 2. Distance is miles for a per-mile exercise and metres for a per-500m one.
-- Cardio sets store 0 reps and no weight.
alter table sets add column if not exists distance numeric;
alter table sets add column if not exists pace_seconds integer;
alter table sets drop constraint if exists sets_cardio_check;
alter table sets add constraint sets_cardio_check check (
  (distance is null and pace_seconds is null)
  or (distance is not null and pace_seconds is not null
      and distance > 0 and pace_seconds > 0)
);

-- 3. Deleting an exercise takes its sets with it, in one atomic step. It used
-- to be refused while any sets existed.
alter table sets drop constraint if exists sets_exercise_id_fkey;
alter table sets add constraint sets_exercise_id_fkey
  foreign key (exercise_id) references exercises(id) on delete cascade;

commit;

-- Have the API pick up the new columns straight away.
notify pgrst, 'reload schema';
