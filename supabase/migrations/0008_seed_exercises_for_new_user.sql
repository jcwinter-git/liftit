-- Seeds a second account with a copy of your exercise list, so a new user
-- starts with the same catalog instead of an empty picker.
--
-- Run this AFTER creating their account in the Supabase dashboard
-- (Authentication > Users > Add user). Replace FRIEND@EXAMPLE.COM below with
-- their email -- in BOTH places (the do block and the verification select at
-- the bottom).
--
-- Copies exercise names and categories only. No workouts and no sets are
-- copied, so none of your logged training is visible to them -- and RLS still
-- scopes every row to its owner, so neither of you can see the other's data.
--
-- Safe to re-run: existing rows are left in place, categories are refreshed.

do $$
declare
  source_id uuid := '934104f9-ff51-4cb9-b568-52f7aba83652';
  friend_email text := 'kurttsuo@gmail.com';
  friend_id uuid;
  seeded integer;
begin
  select id into friend_id
  from auth.users
  where lower(email) = lower(friend_email);

  if friend_id is null then
    raise exception
      'No account found for %. Create the user in Authentication > Users first.',
      friend_email;
  end if;

  if friend_id = source_id then
    raise exception
      'friend_email resolves to your own account -- set it to their email.';
  end if;

  insert into exercises (user_id, name, category)
  select friend_id, e.name, e.category
  from exercises e
  where e.user_id = source_id
    -- The app creates Run and Erg itself, with the units they need.
    and e.category <> 'Cardio'
  on conflict (user_id, name) do update set category = excluded.category;

  get diagnostics seeded = row_count;
  raise notice 'Seeded % exercises for %.', seeded, friend_email;
end $$;

-- Verification: lists what the new account can now pick from.
select u.email, e.category, e.name
from exercises e
join auth.users u on u.id = e.user_id
where lower(u.email) = lower('kurttsuo@gmail.com')
order by e.category, e.name;
