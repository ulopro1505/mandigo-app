import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { BackButton, Button, Card, CheckCircle, Chip, EmptyState, Loading, Screen, SectionTitle, Txt } from '@/components/ui';
import { setTaskStatus } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { ChecklistItem, Task } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { categoryColor, palette, spacing } from '@/theme';

export default function TaskDetailScreen() {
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

  const back = () => (router.canGoBack() ? router.back() : router.replace('/tasks'));

  if (task.loading) return <Loading />;

  const data = task.data;
  if (!data) {
    return (
      <Screen maxWidth={720}>
        <BackButton onPress={back} />
        <View style={{ marginTop: spacing.xl }}>
          <EmptyState icon="alert-circle-outline" title="Task not found" message={task.error ?? 'It may have been removed.'} />
        </View>
      </Screen>
    );
  }

  const isDone = data.status === 'completed';
  const items = checklist.data ?? [];

  return (
    <Screen maxWidth={720}>
      <BackButton onPress={back} />

      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: spacing.xl }}>
        <Chip label={data.category} color={categoryColor[data.category]} />
        {data.priority === 'high' ? <Chip label="High priority" color={palette.red} /> : null}
        {data.duration_minutes ? <Chip label={`${data.duration_minutes} min`} /> : null}
        {data.source === 'assigned' ? <Chip label="From your coach" color={palette.volt} /> : null}
      </View>

      <Txt
        variant="title"
        style={{ marginTop: spacing.md, textDecorationLine: isDone ? 'line-through' : 'none' }}
        color={isDone ? palette.textMuted : palette.text}
      >
        {data.title}
      </Txt>

      {data.description ? (
        <Txt color={palette.textMuted} style={{ marginTop: spacing.md, lineHeight: 23 }}>
          {data.description}
        </Txt>
      ) : null}

      {data.notes ? (
        <>
          <SectionTitle>Notes</SectionTitle>
          <Card>
            <Txt color={palette.textMuted} style={{ lineHeight: 23 }}>
              {data.notes}
            </Txt>
          </Card>
        </>
      ) : null}

      {items.length > 0 ? (
        <>
          <SectionTitle>Checklist</SectionTitle>
          <Card padded={false}>
            {items.map((item, i) => (
              <View
                key={item.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingHorizontal: 18,
                  paddingVertical: 12,
                  borderTopWidth: i === 0 ? 0 : 1,
                  borderTopColor: palette.border,
                }}
              >
                <Txt
                  variant="label"
                  style={{ flex: 1, textDecorationLine: item.is_done ? 'line-through' : 'none' }}
                  color={item.is_done ? palette.textFaint : palette.text}
                >
                  {item.label}
                </Txt>
                <CheckCircle
                  done={item.is_done}
                  label={item.label}
                  onPress={async () => {
                    await supabase.from('task_checklist_items').update({ is_done: !item.is_done }).eq('id', item.id);
                    bump();
                  }}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <Button
        label={isDone ? 'Mark as not done' : 'Mark as done'}
        icon={isDone ? 'refresh' : 'checkmark'}
        variant={isDone ? 'secondary' : 'primary'}
        style={{ marginTop: spacing.xxl }}
        onPress={async () => {
          await setTaskStatus(data.id, isDone ? 'not_started' : 'completed');
          bump();
        }}
      />
    </Screen>
  );
}
