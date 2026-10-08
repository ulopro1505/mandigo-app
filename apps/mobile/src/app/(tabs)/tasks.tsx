import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';

import { Card, CheckCircle, Chip, EmptyState, ErrorText, PageHeader, Screen, Txt } from '@/components/ui';
import { createTask, fetchAllTasks, setTaskStatus } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { TaskCategory } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { categoryColor, font, palette, radius, spacing } from '@/theme';

const FILTERS: { value: TaskCategory | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'fitness', label: 'Fitness' },
  { value: 'nutrition', label: 'Nutrition' },
  { value: 'general', label: 'General' },
  { value: 'work', label: 'Work' },
  { value: 'school', label: 'School' },
];

const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

export default function TasksScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const [nonce, setNonce] = useState(0);
  const bump = () => setNonce((n) => n + 1);

  const { data, loading, error } = useAsync(() => fetchAllTasks(), [nonce]);
  const [filter, setFilter] = useState<TaskCategory | 'all'>('all');
  const [newTitle, setNewTitle] = useState('');

  const { open, done } = useMemo(() => {
    const all = (data ?? []).filter((x) => filter === 'all' || x.category === filter);
    return {
      open: all.filter((x) => x.status !== 'completed'),
      done: all.filter((x) => x.status === 'completed'),
    };
  }, [data, filter]);

  async function add() {
    if (!newTitle.trim() || !session) return;
    await createTask({ userId: session.user.id, title: newTitle.trim(), category: 'general' });
    setNewTitle('');
    bump();
  }

  async function toggle(id: string, status: string) {
    await setTaskStatus(id, status === 'completed' ? 'not_started' : 'completed');
    bump();
  }

  function List({ items }: { items: typeof open }) {
    return (
      <Card padded={false}>
        {items.map((task, i) => {
          const isDone = task.status === 'completed';
          return (
            <Pressable
              key={task.id}
              onPress={() => router.push(`/task/${task.id}`)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: 18,
                paddingVertical: 14,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: palette.border,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt
                  variant="label"
                  color={isDone ? palette.textFaint : palette.text}
                  style={{ textDecorationLine: isDone ? 'line-through' : 'none' }}
                  numberOfLines={2}
                >
                  {task.title}
                </Txt>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                  <Chip label={task.category} color={categoryColor[task.category]} />
                  {task.priority === 'high' ? <Chip label="High" color={palette.red} /> : null}
                  {task.source === 'assigned' ? <Chip label="Coach" color={palette.volt} /> : null}
                </View>
              </View>
              <CheckCircle
                done={isDone}
                label={`${task.title}, ${isDone ? 'done' : 'not done'}`}
                onPress={() => toggle(task.id, task.status)}
              />
            </Pressable>
          );
        })}
      </Card>
    );
  }

  return (
    <Screen
      maxWidth={760}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={bump} tintColor={palette.volt} />}
    >
      <PageHeader overline="Tasks" title="Your list" subtitle="What your coach asked for, and what you added." />

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          backgroundColor: palette.surface,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: palette.border,
          paddingLeft: spacing.lg,
          paddingRight: 6,
          paddingVertical: 6,
        }}
      >
        <TextInput
          value={newTitle}
          onChangeText={setNewTitle}
          placeholder="Add a task"
          placeholderTextColor={palette.textFaint}
          onSubmitEditing={add}
          returnKeyType="done"
          style={{ flex: 1, color: palette.text, fontFamily: font.medium, fontSize: 15, paddingVertical: 8, ...noOutline }}
        />
        <Pressable
          onPress={add}
          disabled={!newTitle.trim()}
          accessibilityLabel="Add task"
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: palette.volt,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: newTitle.trim() ? 1 : 0.35,
          }}
        >
          <Ionicons name="add" size={22} color={palette.voltText} />
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.lg }}
      >
        {FILTERS.map((f) => {
          const on = filter === f.value;
          return (
            <Pressable
              key={f.value}
              onPress={() => setFilter(f.value)}
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: 9,
                borderRadius: radius.pill,
                backgroundColor: on ? palette.text : palette.surface,
                borderWidth: 1,
                borderColor: on ? palette.text : palette.border,
              }}
            >
              <Txt variant="label" color={on ? palette.bg : palette.textMuted}>
                {f.label}
              </Txt>
            </Pressable>
          );
        })}
      </ScrollView>

      {open.length === 0 && done.length === 0 ? (
        <EmptyState
          icon="checkbox-outline"
          title="Nothing here"
          message={filter !== 'all' ? 'No tasks in this category.' : 'Add your first task above.'}
        />
      ) : (
        <View style={{ gap: spacing.lg }}>
          {open.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Txt variant="overline" color={palette.textMuted}>
                To do · {open.length}
              </Txt>
              <List items={open} />
            </View>
          ) : null}
          {done.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Txt variant="overline" color={palette.textMuted}>
                Done · {done.length}
              </Txt>
              <List items={done} />
            </View>
          ) : null}
        </View>
      )}

      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
