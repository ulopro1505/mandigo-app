import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BackButton,
  Button,
  Card,
  CheckCircle,
  Chip,
  Columns,
  EmptyState,
  ErrorText,
  Loading,
  Metric,
  ProgressBar,
  Ring,
  Screen,
  Txt,
} from '@/components/ui';
import { fetchSessionSets, fetchWorkoutExercises, openSession, setExerciseCompleted } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { Workout } from '@/lib/types';
import { shortDate, todayIso } from '@/lib/dates';
import { useAsync } from '@/lib/useAsync';
import { font, palette, radius, spacing, useLayout } from '@/theme';

export default function WorkoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const { session: auth } = useAuth();
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();

  // Ticked exercises by workout_exercise id. Seeded from the database so
  // progress survives closing the app, and set optimistically so a tap feels
  // instant on a slow gym connection.
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const workout = useAsync(async () => {
    const { data, error: e } = await supabase.from('workouts').select('*').eq('id', id).single();
    if (e) throw new Error(e.message);
    return data as Workout;
  }, [id]);
  const exercises = useAsync(() => fetchWorkoutExercises(id), [id]);

  const userId = auth?.user.id;
  const program = workout.data;

  /* Which day this session counts for. The link says, when it came from a day
     on Today or the week view; otherwise a programme pinned to a date uses that
     date, and anything else uses today. Recording against "whenever it was
     opened" would mark Friday's workout done on Thursday and leave Friday
     empty, and the week view would contradict the profile's total. */
  const sessionDate =
    typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? date
      : (program?.scheduled_date ?? todayIso());

  useEffect(() => {
    let cancelled = false;
    // Wait for the programme, or a pinned date would be missed and the session
    // opened against today instead.
    if (!userId || !id || !program) return;
    (async () => {
      try {
        const s = await openSession(userId, id, sessionDate);
        const sets = await fetchSessionSets(s.id);
        if (cancelled) return;
        setSessionId(s.id);
        setDone(
          Object.fromEntries(
            sets
              .filter((x) => x.is_completed && x.workout_exercise_id)
              .map((x) => [x.workout_exercise_id as string, true]),
          ),
        );
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, id, program, sessionDate]);

  if (workout.loading) return <Loading />;

  const w = workout.data;
  if (!w) {
    return (
      <Screen>
        <BackButton onPress={() => router.back()} />
        <EmptyState icon="alert-circle-outline" title="Workout not found" message={workout.error ?? 'It may have been removed.'} />
      </Screen>
    );
  }

  const list = exercises.data ?? [];
  const doneCount = list.filter((e) => done[e.id]).length;
  const allDone = list.length > 0 && doneCount === list.length;
  const totalSets = list.reduce((sum, e) => sum + e.sets, 0);

  async function toggle(we: (typeof list)[number]) {
    if (!sessionId) return;
    const next = !done[we.id];
    setDone((prev) => ({ ...prev, [we.id]: next }));
    setSaving(we.id);
    setError(null);
    try {
      await setExerciseCompleted(sessionId, we, next);
    } catch (e) {
      // Put the tick back: pretending the write worked would show the member a
      // finished workout their coach never receives.
      setDone((prev) => ({ ...prev, [we.id]: !next }));
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(null);
    }
  }

  const header = (
    <View style={{ marginBottom: spacing.xl }}>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/fitness'))} />
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xl, flexWrap: 'wrap' }}>
        <Chip label={w.type} color={palette.volt} />
        <Chip label={w.difficulty} />
        {sessionDate !== todayIso() ? <Chip label={`For ${shortDate(sessionDate)}`} color={palette.sky} /> : null}
      </View>
      <Txt variant={wide ? 'display' : 'title'} style={{ marginTop: spacing.md }}>
        {w.name}
      </Txt>
      {w.goal ? (
        <Txt color={palette.textMuted} style={{ marginTop: spacing.xs }}>
          {w.goal}
        </Txt>
      ) : null}
      <View style={{ flexDirection: 'row', gap: spacing.xxl, marginTop: spacing.xl }}>
        <Metric value={list.length} label="Exercises" />
        <Metric value={totalSets} label="Total sets" />
        {w.duration_minutes ? <Metric value={w.duration_minutes} unit="min" label="Duration" /> : null}
      </View>
    </View>
  );

  const exerciseList =
    list.length === 0 ? (
      <EmptyState icon="barbell-outline" title="No exercises yet" message="Your coach has not added any movements." />
    ) : (
      <View style={{ gap: spacing.md }}>
        {list.map((we, i) => {
          const ex = we.exercise;
          const isDone = !!done[we.id];
          return (
            <Card key={we.id} style={{ opacity: isDone ? 0.62 : 1 }}>
              <View style={{ flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start' }}>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: palette.surfaceRaised,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 2,
                  }}
                >
                  <Txt variant="caption" style={{ fontFamily: font.bold }}>
                    {i + 1}
                  </Txt>
                </View>

                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt
                    variant="heading"
                    style={{ textDecorationLine: isDone ? 'line-through' : 'none' }}
                  >
                    {ex?.name ?? 'Exercise'}
                  </Txt>
                  <Txt variant="label" color={palette.volt} style={{ marginTop: 4 }}>
                    {we.sets} × {we.reps} · {we.rest_seconds}s rest
                  </Txt>
                  {ex?.muscle_group || ex?.equipment ? (
                    <Txt variant="caption" color={palette.textMuted} style={{ marginTop: 4 }}>
                      {[ex?.muscle_group, ex?.equipment].filter(Boolean).join(' · ')}
                    </Txt>
                  ) : null}

                  {we.notes ? (
                    <View
                      style={{
                        marginTop: spacing.md,
                        backgroundColor: palette.voltSoft,
                        borderRadius: radius.md,
                        padding: spacing.md,
                        flexDirection: 'row',
                        gap: spacing.sm,
                      }}
                    >
                      <Ionicons name="chatbubble-ellipses" size={15} color={palette.volt} style={{ marginTop: 2 }} />
                      <Txt variant="label" style={{ flex: 1 }}>
                        {we.notes}
                      </Txt>
                    </View>
                  ) : null}

                  {ex?.coaching_cues && !isDone ? (
                    <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
                      <Ionicons name="bulb-outline" size={15} color={palette.sun} style={{ marginTop: 2 }} />
                      <Txt variant="caption" color={palette.textMuted} style={{ flex: 1, lineHeight: 18 }}>
                        {ex.coaching_cues}
                      </Txt>
                    </View>
                  ) : null}
                </View>

                <CheckCircle
                  done={isDone}
                  busy={saving === we.id}
                  onPress={sessionId ? () => toggle(we) : undefined}
                  label={`${ex?.name ?? 'Exercise'}, ${isDone ? 'done' : 'not done'}`}
                />
              </View>
            </Card>
          );
        })}
      </View>
    );

  const summary = (
    <Card style={{ padding: spacing.xl, alignItems: 'center' }}>
      <Ring value={doneCount} max={Math.max(list.length, 1)} size={132} stroke={11}>
        <Txt variant="number" style={{ fontSize: 34, lineHeight: 38 }}>
          {doneCount}/{list.length}
        </Txt>
        <Txt variant="caption" color={palette.textMuted}>
          exercises
        </Txt>
      </Ring>
      <Txt variant="heading" style={{ marginTop: spacing.xl, textAlign: 'center' }}>
        {allDone ? 'Workout complete' : doneCount === 0 ? 'Ready when you are' : 'Keep going'}
      </Txt>
      <Txt variant="caption" color={palette.textMuted} style={{ marginTop: 4, textAlign: 'center' }}>
        {allDone
          ? 'Your coach can see this straight away.'
          : 'Tick each exercise as you finish it. Progress saves as you go.'}
      </Txt>
    </Card>
  );

  if (wide) {
    return (
      <Screen>
        {header}
        <Columns ratio={[3, 2]}>
          <View>{exerciseList}</View>
          {summary}
        </Columns>
        {error ? <ErrorText>Could not save: {error}</ErrorText> : null}
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <Screen>
        {header}
        {exerciseList}
        {allDone ? (
          <Card highlight style={{ marginTop: spacing.lg, alignItems: 'center', padding: spacing.xl }}>
            <Ionicons name="trophy" size={30} color={palette.volt} />
            <Txt variant="heading" style={{ marginTop: spacing.md }}>
              Workout complete
            </Txt>
            <Txt variant="caption" color={palette.textMuted} style={{ marginTop: 4 }}>
              Your coach can see this straight away.
            </Txt>
            <Button
              label="Back to training"
              variant="secondary"
              size="sm"
              onPress={() => router.replace('/fitness')}
              style={{ marginTop: spacing.lg }}
            />
          </Card>
        ) : null}
        {error ? <ErrorText>Could not save: {error}</ErrorText> : null}
      </Screen>

      {list.length > 0 ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: palette.bg,
            borderTopWidth: 1,
            borderTopColor: palette.border,
            paddingHorizontal: 20,
            paddingTop: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.lg),
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm }}>
            <Txt variant="label">{allDone ? 'All done' : 'Progress'}</Txt>
            <Txt variant="label" color={palette.textMuted}>
              {doneCount} / {list.length}
            </Txt>
          </View>
          <ProgressBar value={doneCount} max={list.length} height={8} />
        </View>
      ) : null}
    </View>
  );
}
