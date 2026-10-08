// Which programme falls on which day, and what the member did about it.
//
// Shared by Today and Training so the two screens cannot disagree about what is
// scheduled -- they used to compute it separately.

import { fromIso, isoDayOfWeek, toIso } from './dates';
import type { SessionStatus, Workout, WorkoutSession } from './types';

export type ProgramWithCount = Workout & { workout_exercises?: { count: number }[] };

export function exerciseCount(p: ProgramWithCount): number {
  return p.workout_exercises?.[0]?.count ?? 0;
}

/** Programmes on one date: anything pinned to that exact day, plus the weekly
 *  repeats that land on it. */
export function programmesOn(programs: ProgramWithCount[], date: string): ProgramWithCount[] {
  const dow = isoDayOfWeek(date);
  return programs.filter((p) => p.scheduled_date === date || p.day_of_week === dow);
}

/** Session status by programme and date. Keyed by both because the same weekly
 *  programme is finished on one Monday and untouched the next. */
export function statusIndex(sessions: WorkoutSession[]) {
  const map = new Map<string, SessionStatus>();
  for (const s of sessions) {
    if (s.workout_id && s.scheduled_for) map.set(`${s.workout_id}|${s.scheduled_for}`, s.status);
  }
  return (workoutId: string, date: string) => map.get(`${workoutId}|${date}`);
}

/** Consecutive days, ending today or yesterday, with at least one finished
 *  workout. Yesterday counts so the streak does not read as broken all morning
 *  before today's session. */
export function currentStreak(sessions: WorkoutSession[], today: string): number {
  const done = new Set(
    sessions.filter((s) => s.status === 'completed' && s.scheduled_for).map((s) => s.scheduled_for as string),
  );

  const cursor = fromIso(today);
  if (!done.has(today)) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (done.has(toIso(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
