import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Badge, Button, Card, Loading, Screen, SectionTitle } from '@/components/ui';
import { setTaskStatus } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { ChecklistItem, Task } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { categoryColor, spacing, useTheme } from '@/theme';

export default function TaskDetailScreen() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [nonce, setNonce] = useState(0);
  const bump = () => setNonce((n) => n + 1);

  const task = useAsync(async () => {
    const { data, error } = await supabase.from('tasks').select('*').eq('id', id).single();
    if (error) throw new Error(error.message);
    return data as Task;
  }, [id, nonce]);

  const checklist = useAsync(async () => {
    const { data, error } = await supabase
      .from('task_checklist_items')
      .select('*')
      .eq('task_id', id)
      .order('position');
    if (error) throw new Error(error.message);
    return (data ?? []) as ChecklistItem[];
  }, [id, nonce]);

  if (task.loading) return <Loading />;

  const data = task.data;
  if (!data) {
    return (
      <Screen>
        <Text style={{ color: t.text, fontSize: 16 }}>{task.error ?? 'Task not found.'}</Text>
        <Button label="Go back" variant="secondary" onPress={() => router.back()} style={{ marginTop: spacing.lg }} />
      </Screen>
    );
  }

  const isDone = data.status === 'completed';

  return (
    <Screen>
      <Pressable onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg }}>
        <Ionicons name="chevron-back" size={22} color={t.textMuted} />
        <Text style={{ color: t.textMuted, fontSize: 15 }}>Back</Text>
      </Pressable>

      <Text style={{ color: t.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.6 }}>{data.title}</Text>

      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, flexWrap: 'wrap' }}>
        <Badge label={data.category} color={categoryColor[data.category]} />
        <Badge label={data.status.replace('_', ' ')} color={isDone ? t.green : t.textMuted} />
        <Badge label={`${data.priority} priority`} color={data.priority === 'high' ? t.red : t.amber} />
        {data.duration_minutes ? <Badge label={`${data.duration_minutes} min`} color={t.blue} /> : null}
      </View>

      {data.description ? (
        <>
          <SectionTitle>Description</SectionTitle>
          <Card>
            <Text style={{ color: t.textMuted, fontSize: 15, lineHeight: 22 }}>{data.description}</Text>
          </Card>
        </>
      ) : null}

      {data.notes ? (
        <>
          <SectionTitle>Notes</SectionTitle>
          <Card>
            <Text style={{ color: t.textMuted, fontSize: 15, lineHeight: 22 }}>{data.notes}</Text>
          </Card>
        </>
      ) : null}

      <SectionTitle>Checklist</SectionTitle>
      {(checklist.data ?? []).length === 0 ? (
        <Card>
          <Text style={{ color: t.textFaint, fontSize: 14 }}>No checklist items for this task.</Text>
        </Card>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {(checklist.data ?? []).map((item) => (
            <Card key={item.id}>
              <Pressable
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
                onPress={async () => {
                  await supabase
                    .from('task_checklist_items')
                    .update({ is_done: !item.is_done })
                    .eq('id', item.id);
                  bump();
                }}
              >
                <Ionicons
                  name={item.is_done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={item.is_done ? t.green : t.textFaint}
                />
                <Text
                  style={{
                    color: t.text,
                    fontSize: 15,
                    textDecorationLine: item.is_done ? 'line-through' : 'none',
                    opacity: item.is_done ? 0.5 : 1,
                  }}
                >
                  {item.label}
                </Text>
              </Pressable>
            </Card>
          ))}
        </View>
      )}

      <Button
        label={isDone ? 'Mark as not started' : 'Mark as completed'}
        variant={isDone ? 'secondary' : 'primary'}
        style={{ marginTop: spacing.xl }}
        onPress={async () => {
          await setTaskStatus(data.id, isDone ? 'not_started' : 'completed');
          bump();
        }}
      />
    </Screen>
  );
}
