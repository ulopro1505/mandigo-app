-- Mandigo 0007: diet plans. A coach writes a nutrition programme as a document
-- and assigns it to one member.
--
-- Deliberately separate from meals/meal_logs: those model a reusable recipe and
-- one member eating it on one day. A diet plan is the coach's written
-- prescription -- prose, not rows -- and needs to survive unchanged even if the
-- recipe library is edited later.
--
-- Written to be re-runnable: these files get pasted into the Supabase SQL
-- editor by hand, often twice, and a failure halfway through leaves the schema
-- in a state nobody can reason about.

create table if not exists public.diet_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(trim(title)) > 0),
  -- The programme itself, as the coach typed it.
  body text not null default '',
  -- Optional macro targets shown alongside the text.
  calories integer check (calories is null or calories >= 0),
  protein_g numeric check (protein_g is null or protein_g >= 0),
  carbs_g numeric check (carbs_g is null or carbs_g >= 0),
  fats_g numeric check (fats_g is null or fats_g >= 0),
  starts_on date,
  ends_on date,
  -- Only one plan is the member's current one; older plans stay as history.
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint diet_plans_date_order check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

create index if not exists diet_plans_user_idx
  on public.diet_plans (user_id, is_active, created_at desc);

drop trigger if exists diet_plans_touch_updated_at on public.diet_plans;
create trigger diet_plans_touch_updated_at
  before update on public.diet_plans
  for each row execute function public.touch_updated_at();

-- Activating a plan retires the member's previous one. Done in the database so
-- it holds no matter which client writes the row.
create or replace function public.deactivate_other_diet_plans()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_active then
    update public.diet_plans
      set is_active = false
      where user_id = new.user_id and id <> new.id and is_active;
  end if;
  return new;
end;
$$;

drop trigger if exists diet_plans_single_active on public.diet_plans;
create trigger diet_plans_single_active
  after insert or update of is_active on public.diet_plans
  for each row execute function public.deactivate_other_diet_plans();

alter table public.diet_plans enable row level security;

drop policy if exists "members read own diet plans" on public.diet_plans;
create policy "members read own diet plans"
  on public.diet_plans for select
  using (user_id = auth.uid());

drop policy if exists "admins manage all diet plans" on public.diet_plans;
create policy "admins manage all diet plans"
  on public.diet_plans for all
  using (public.is_admin())
  with check (public.is_admin());
