import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';

import { Badge, Button, Card, EmptyState, PageHeader, Screen, SectionTitle } from '@/components/ui';
import { createTask, fetchAllTasks, setTaskStatus } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { TaskCategory } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { categoryColor, radius, spacing, useTheme } from '@/theme';

const CATEGORIES: (TaskCategory | 'all')[] = ['all', 'general', 'fitness', 'nutrition', 'work', 'school'];

export default function TasksScreen() {
  const t = useTheme();
  const router = useRouter();
  const { session } = useAuth();
  const [nonce, setNonce] = useState(0);
  const bump = () => setNonce((n) => n + 1);

  const { data, loading, error } = useAsync(() => fetchAllTasks(), [nonce]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<TaskCategory | 'all'>('all');
  const [newTitle, setNewTitle] = useState('');

  const tasks = useMemo(() => {
    const all = data ?? [];
    return all.filter((x) => {
      const matchesCategory = filter === 'all' || x.category === filter;
      const matchesSearch = !search.trim() || x.title.toLowerCase().includes(search.trim().toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [data, filter, search]);

  async function add() {
    if (!newTitle.trim() || !session) return;
    await createTask({ userId: session.user.id, title: newTitle.trim(), category: 'general' });
    setNewTitle('');
    bump();
  }

  return (
    <Screen refreshControl={<RefreshControl refreshing={loading} onRefresh={bump} tintColor={t.brand} />}>
      <PageHeader title="Tasks" subtitle="Everything on your plate, in one place." />

      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <TextInput
            value={newTitle}
            onChangeText={setNewTitle}
            placeholder="Add a task…"
            placeholderTextColor={t.textFaint}
            onSubmitEditing={add}
            returnKeyType="done"
            style={{
              flex: 1,
              color: t.text,
              backgroundColor: t.surfaceRaised,
              borderRadius: radius.sm,
              paddingHorizontal: spacing.md,
              paddingVertical: 12,
              fontSize: 15,
            }}
          />
          <Button label="Add" onPress={add} style={{ paddingVertical: 12 }} />
        </View>
      </Card>

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search tasks…"
        placeholderTextColor={t.textFaint}
        style={{
          color: t.text,
          backgroundColor: t.surface,
          borderRadius: radius.md,
          paddingHorizontal: spacing.lg,
          paddingVertical: 12,
          fontSize: 15,
          marginTop: spacing.md,
        }}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.md }}
      >
        {CATEGORIES.map((c) => {
          const active = filter === c;
          return (
            <Pressable
              key={c}
              onPress={() => setFilter(c)}
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: 8,
                borderRadius: radius.pill,
                backgroundColor: active ? t.brand : t.surface,
              }}
            >
              <Text style={{ color: active ? '#fff' : t.textMuted, fontSize: 13, fontWeight: '600' }}>{c}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <SectionTitle>{tasks.length} task{tasks.length === 1 ? '' : 's'}</SectionTitle>

      {tasks.length === 0 ? (
        <EmptyState
          title="No tasks found"
          message={search || filter !== 'all' ? 'Try another filter or search term.' : 'Add your first task above.'}
        />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {tasks.map((task) => (
            <Card key={task.id} accent={categoryColor[task.category]} onPress={() => router.push(`/task/${task.id}`)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Pressable
                  hitSlop={10}
                  onPress={async () => {
                    await setTaskStatus(task.id, task.status === 'completed' ? 'not_started' : 'completed');
                    bump();
                  }}
                >
                  <Ionicons
                    name={task.status === 'completed' ? 'checkmark-circle' : 'ellipse-outline'}
                    size={24}
                    color={task.status === 'completed' ? t.green : t.textFaint}
                  />
                </Pressable>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: t.text,
                      fontSize: 15,
                      fontWeight: '600',
                      textDecorationLine: task.status === 'completed' ? 'line-through' : 'none',
                      opacity: task.status === 'completed' ? 0.5 : 1,
                    }}
                  >
                    {task.title}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: 6 }}>
                    <Badge label={task.category} color={categoryColor[task.category]} />
                    <Badge
                      label={task.priority}
                      color={task.priority === 'high' ? t.red : task.priority === 'low' ? t.textFaint : t.amber}
                    />
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={t.textFaint} />
              </View>
            </Card>
          ))}
        </View>
      )}

      {error ? <Text style={{ color: t.red, marginTop: spacing.lg }}>{error}</Text> : null}
    </Screen>
  );
}
