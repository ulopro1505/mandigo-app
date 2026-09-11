import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Badge, Card, EmptyState, Loading, ProgressBar, Screen, SectionTitle } from '@/components/ui';
import {
  fetchSessionSets,
  fetchWorkoutExercises,
  openSession,
  setExerciseCompleted,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { Workout } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { radius, spacing, useTheme } from '@/theme';

export default function WorkoutDetailScreen() {
  const t = useTheme();
  const router = useRouter();
  const { session: auth } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();

  // Which exercises are ticked, keyed by workout_exercise id. Seeded from the
  // database so progress survives closing the app, and echoed optimistically so
  // a tap feels instant on a phone with a slow connection.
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
  useEffect(() => {
    let cancelled = false;
    if (!userId || !id) return;

    (async () => {
      try {
        const s = await openSession(userId, id);
        const sets = await fetchSessionSets(s.id);
        if (cancelled) return;
        setSessionId(s.id);
        // A set row exists only for a finished set, so any row means ticked.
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
  }, [userId, id]);

  if (workout.loading) return <Loading />;

  const w = workout.data;
  if (!w) {
    return (
      <Screen>
        <Text style={{ color: t.text }}>{workout.error ?? 'Workout not found.'}</Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: spacing.lg }}>
          <Text style={{ color: t.brand, fontWeight: '600' }}>Go back</Text>
        </Pressable>
      </Screen>
    );
  }

  const list = exercises.data ?? [];
  const doneCount = list.filter((e) => done[e.id]).length;
  const allDone = list.length > 0 && doneCount === list.length;

  async function toggle(we: (typeof list)[number]) {
    if (!sessionId) return;
    const next = !done[we.id];

    setDone((prev) => ({ ...prev, [we.id]: next }));
    setSaving(we.id);
    setError(null);

    try {
      await setExerciseCompleted(sessionId, we, next);
    } catch (e) {
      // Put the tick back where it was; pretending the write worked would show
      // the member a finished workout their coach never receives.
      setDone((prev) => ({ ...prev, [we.id]: !next }));
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(null);
    }
  }

  return (
    <Screen>
      <Pressable
        onPress={() => router.back()}
        style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg }}
      >
        <Ionicons name="chevron-back" size={22} color={t.textMuted} />
        <Text style={{ color: t.textMuted, fontSize: 15 }}>Back</Text>
      </Pressable>

      <Text style={{ color: t.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.6 }}>
        {w.name}
      </Text>
      {w.goal ? (
        <Text style={{ color: t.textMuted, fontSize: 15, marginTop: spacing.xs }}>{w.goal}</Text>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, flexWrap: 'wrap' }}>
        <Badge label={w.type} color={t.brand} />
        <Badge label={w.difficulty} color={t.blue} />
        {w.duration_minutes ? (
          <Badge label={`${w.duration_minutes} min`} color={t.textMuted} />
        ) : null}
        {allDone ? <Badge label="Completed" color={t.green} /> : null}
      </View>

      {w.target_muscles.length ? (
        <Text style={{ color: t.textFaint, fontSize: 13, marginTop: spacing.md }}>
          Targets: {w.target_muscles.join(', ')}
        </Text>
      ) : null}

      {list.length > 0 ? (
        <View style={{ marginTop: spacing.xl }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={{ color: t.textMuted, fontSize: 13 }}>
              {allDone ? 'Workout complete' : 'Progress'}
            </Text>
            <Text style={{ color: t.text, fontSize: 13, fontWeight: '600' }}>
              {doneCount} / {list.length}
            </Text>
          </View>
          <ProgressBar value={doneCount} max={list.length} color={allDone ? t.green : t.brand} />
        </View>
      ) : null}

      <SectionTitle>Exercises</SectionTitle>

      {list.length === 0 ? (
        <EmptyState
          title="No exercises yet"
          message="Your coach has not added any movements to this programme."
        />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {list.map((we, i) => {
            const ex = we.exercise;
            const isDone = !!done[we.id];
            return (
              <Card key={we.id}>
                <View style={{ flexDirection: 'row', gap: spacing.md }}>
                  <Pressable
                    hitSlop={8}
                    disabled={!sessionId || saving === we.id}
                    onPress={() => toggle(we)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isDone }}
                    accessibilityLabel={`${ex?.name ?? 'Exercise'}, ${isDone ? 'done' : 'not done'}`}
                  >
                    {saving === we.id ? (
                      <ActivityIndicator size="small" color={t.brand} />
                    ) : (
                      <Ionicons
                        name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
                        size={24}
                        color={isDone ? t.green : t.textFaint}
                      />
                    )}
                  </Pressable>

                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: isDone ? t.textMuted : t.text,
                        fontSize: 16,
                        fontWeight: '600',
                        textDecorationLine: isDone ? 'line-through' : 'none',
                      }}
                    >
                      {i + 1}. {ex?.name ?? 'Exercise'}
                    </Text>
                    <Text style={{ color: t.brand, fontSize: 14, fontWeight: '600', marginTop: 4 }}>
                      {we.sets} sets × {we.reps} reps · {we.rest_seconds}s rest
                    </Text>
                    {ex?.muscle_group ? (
                      <View style={{ marginTop: spacing.sm, flexDirection: 'row' }}>
                        <Badge label={ex.muscle_group} color={t.blue} />
                      </View>
                    ) : null}
                    {we.notes ? (
                      <Text style={{ color: t.text, fontSize: 13, marginTop: spacing.sm }}>
                        {we.notes}
                      </Text>
                    ) : null}
                    {ex?.coaching_cues ? (
                      <Text
                        style={{
                          color: t.textFaint,
                          fontSize: 13,
                          lineHeight: 19,
                          marginTop: spacing.sm,
                        }}
                      >
                        {ex.coaching_cues}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      )}

      {allDone ? (
        <View
          style={{
            marginTop: spacing.xl,
            backgroundColor: t.green + '1A',
            borderRadius: radius.lg,
            padding: spacing.lg,
            alignItems: 'center',
          }}
        >
          <Ionicons name="checkmark-circle" size={28} color={t.green} />
          <Text style={{ color: t.text, fontSize: 16, fontWeight: '700', marginTop: spacing.sm }}>
            Workout complete
          </Text>
          <Text style={{ color: t.textMuted, fontSize: 13, marginTop: 2, textAlign: 'center' }}>
            Your coach can see this straight away.
          </Text>
        </View>
      ) : null}

      {error ? (
        <Text style={{ color: t.red, marginTop: spacing.lg, fontSize: 13 }}>
          Could not save: {error}
        </Text>
      ) : null}
    </Screen>
  );
}
