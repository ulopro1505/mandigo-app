import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Badge, Button, Card, EmptyState, Loading, Screen, SectionTitle } from '@/components/ui';
import { fetchWorkoutExercises } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { Workout } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { spacing, useTheme } from '@/theme';

export default function WorkoutDetailScreen() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [completed, setCompleted] = useState<Record<string, boolean>>({});

  const workout = useAsync(async () => {
    const { data, error } = await supabase.from('workouts').select('*').eq('id', id).single();
    if (error) throw new Error(error.message);
    return data as Workout;
  }, [id]);

  const exercises = useAsync(() => fetchWorkoutExercises(id), [id]);

  if (workout.loading) return <Loading />;

  const w = workout.data;
  if (!w) {
    return (
      <Screen>
        <Text style={{ color: t.text }}>{workout.error ?? 'Workout not found.'}</Text>
        <Button label="Go back" variant="secondary" onPress={() => router.back()} style={{ marginTop: spacing.lg }} />
      </Screen>
    );
  }

  const list = exercises.data ?? [];
  const doneCount = list.filter((e) => completed[e.id]).length;

  return (
    <Screen>
      <Pressable
        onPress={() => router.back()}
        style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg }}
      >
        <Ionicons name="chevron-back" size={22} color={t.textMuted} />
        <Text style={{ color: t.textMuted, fontSize: 15 }}>Back</Text>
      </Pressable>

      <Text style={{ color: t.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.6 }}>{w.name}</Text>
      {w.goal ? (
        <Text style={{ color: t.textMuted, fontSize: 15, marginTop: spacing.xs }}>{w.goal}</Text>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, flexWrap: 'wrap' }}>
        <Badge label={w.type} color={t.brand} />
        <Badge label={w.difficulty} color={t.blue} />
        {w.duration_minutes ? <Badge label={`${w.duration_minutes} min`} color={t.textMuted} /> : null}
        {w.estimated_calories ? <Badge label={`~${w.estimated_calories} kcal`} color={t.amber} /> : null}
      </View>

      {w.target_muscles.length ? (
        <Text style={{ color: t.textFaint, fontSize: 13, marginTop: spacing.md }}>
          Targets: {w.target_muscles.join(', ')}
        </Text>
      ) : null}

      <SectionTitle>
        Exercises ({doneCount}/{list.length})
      </SectionTitle>

      {list.length === 0 ? (
        <EmptyState
          title="No exercises yet"
          message="This workout has no exercises programmed. Run supabase/seed.sql or add them from the backoffice."
        />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {list.map((we, i) => {
            const ex = we.exercise;
            const isDone = !!completed[we.id];
            return (
              <Card key={we.id}>
                <View style={{ flexDirection: 'row', gap: spacing.md }}>
                  <Pressable
                    hitSlop={8}
                    onPress={() => setCompleted((prev) => ({ ...prev, [we.id]: !prev[we.id] }))}
                  >
                    <Ionicons
                      name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
                      size={24}
                      color={isDone ? t.green : t.textFaint}
                    />
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>
                      {i + 1}. {ex?.name ?? 'Exercise'}
                    </Text>
                    <Text style={{ color: t.brand, fontSize: 14, fontWeight: '600', marginTop: 4 }}>
                      {we.sets} sets × {we.reps} reps · {we.rest_seconds}s rest
                    </Text>
                    {ex?.muscle_group ? (
                      <View style={{ marginTop: spacing.sm }}>
                        <Badge label={ex.muscle_group} color={t.blue} />
                      </View>
                    ) : null}
                    {ex?.instructions ? (
                      <Text style={{ color: t.textMuted, fontSize: 14, lineHeight: 20, marginTop: spacing.md }}>
                        {ex.instructions}
                      </Text>
                    ) : null}
                    {ex?.coaching_cues ? (
                      <Text style={{ color: t.textFaint, fontSize: 13, lineHeight: 19, marginTop: spacing.sm }}>
                        Cues: {ex.coaching_cues}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <Button label="Mark workout as completed" style={{ marginTop: spacing.xl }} onPress={() => router.back()} />
    </Screen>
  );
}
