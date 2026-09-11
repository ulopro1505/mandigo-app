import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, Text, TextInput, View } from 'react-native';

import { Badge, Card, EmptyState, PageHeader, ProgressBar, Screen, SectionTitle, Stat } from '@/components/ui';
import {
  convertCaptureToTask,
  createCapture,
  fetchCaptures,
  fetchEvents,
  fetchTasks,
  setTaskStatus,
  today,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAsync } from '@/lib/useAsync';
import { categoryColor, radius, spacing, useTheme } from '@/theme';

export default function DashboardScreen() {
  const t = useTheme();
  const router = useRouter();
  const { profile, session, signOut } = useAuth();
  const userId = session?.user.id;
  const date = today();
  const [nonce, setNonce] = useState(0);
  const bump = () => setNonce((n) => n + 1);

  const tasks = useAsync(() => fetchTasks({ date }), [date, nonce]);
  const events = useAsync(() => fetchEvents(date), [date, nonce]);
  const captures = useAsync(() => fetchCaptures(), [nonce]);

  const [captureText, setCaptureText] = useState('');
  const [busy, setBusy] = useState(false);

  const list = tasks.data ?? [];
  const done = list.filter((x) => x.status === 'completed').length;
  const firstName = (profile?.full_name ?? '').split(' ')[0];

  async function toggle(id: string, current: string) {
    await setTaskStatus(id, current === 'completed' ? 'not_started' : 'completed');
    bump();
  }

  async function submitCapture() {
    if (!captureText.trim() || !userId) return;
    setBusy(true);
    try {
      await createCapture(userId, captureText.trim());
      setCaptureText('');
      bump();
    } finally {
      setBusy(false);
    }
  }

  const refreshing = tasks.loading || events.loading;

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={bump} tintColor={t.brand} />}>
      <PageHeader
        title={firstName ? `Good to see you, ${firstName}` : 'Dashboard'}
        subtitle="Your daily control center."
      />

      <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' }}>
        <Stat label="Today's tasks" value={`${done}/${list.length}`} hint="completed" />
        <Stat label="Events today" value={String(events.data?.length ?? 0)} hint="scheduled" />
      </View>

      <Card style={{ marginTop: spacing.md }}>
        <Text style={{ color: t.textMuted, fontSize: 13, marginBottom: spacing.sm }}>Daily progress</Text>
        <ProgressBar value={done} max={Math.max(list.length, 1)} />
        <Text style={{ color: t.textFaint, fontSize: 12, marginTop: spacing.sm }}>
          {list.length === 0
            ? 'Nothing scheduled yet'
            : `${Math.round((done / list.length) * 100)}% of today complete`}
        </Text>
      </Card>

      <SectionTitle>Quick Capture</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <TextInput
            value={captureText}
            onChangeText={setCaptureText}
            placeholder="Capture a thought, task, or idea…"
            placeholderTextColor={t.textFaint}
            onSubmitEditing={submitCapture}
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
          <Pressable
            onPress={submitCapture}
            disabled={busy || !captureText.trim()}
            style={{
              backgroundColor: t.brand,
              borderRadius: radius.sm,
              padding: 12,
              opacity: busy || !captureText.trim() ? 0.4 : 1,
            }}
          >
            <Ionicons name="add" size={20} color="#fff" />
          </Pressable>
        </View>

        {(captures.data ?? []).slice(0, 4).map((c) => (
          <View
            key={c.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: spacing.md,
              gap: spacing.sm,
            }}
          >
            <Text style={{ color: t.textMuted, fontSize: 14, flex: 1 }} numberOfLines={1}>
              {c.content}
            </Text>
            {c.converted_task_id ? (
              <Badge label="Converted" color={t.green} />
            ) : (
              <Pressable
                onPress={async () => {
                  if (!userId) return;
                  await convertCaptureToTask(c, userId);
                  bump();
                }}
              >
                <Text style={{ color: t.brand, fontSize: 13, fontWeight: '600' }}>Convert to task</Text>
              </Pressable>
            )}
          </View>
        ))}
      </Card>

      <SectionTitle>Today&apos;s Tasks</SectionTitle>
      {list.length === 0 ? (
        <EmptyState title="Nothing scheduled" message="Capture something above or add a task to get started." />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {list.map((task) => (
            <Card key={task.id} accent={categoryColor[task.category]} onPress={() => router.push(`/task/${task.id}`)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Pressable onPress={() => toggle(task.id, task.status)} hitSlop={10}>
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
                  <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: 6, alignItems: 'center' }}>
                    <Badge label={task.category} color={categoryColor[task.category]} />
                    {task.duration_minutes ? (
                      <Text style={{ color: t.textFaint, fontSize: 12 }}>{task.duration_minutes} min</Text>
                    ) : null}
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={t.textFaint} />
              </View>
            </Card>
          ))}
        </View>
      )}

      <SectionTitle>Today&apos;s Calendar</SectionTitle>
      {(events.data ?? []).length === 0 ? (
        <EmptyState title="No events today" message="Your schedule is clear." />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {(events.data ?? []).map((e) => (
            <Card key={e.id} accent={categoryColor[e.category]}>
              <Text style={{ color: t.text, fontSize: 15, fontWeight: '600' }}>{e.title}</Text>
              <Text style={{ color: t.textMuted, fontSize: 13, marginTop: 4 }}>
                {new Date(e.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                {e.location ? ` · ${e.location}` : ''}
              </Text>
            </Card>
          ))}
        </View>
      )}

      {tasks.error ? (
        <Text style={{ color: t.red, fontSize: 13, marginTop: spacing.lg }}>{tasks.error}</Text>
      ) : null}

      <Pressable onPress={signOut} style={{ marginTop: spacing.xxl, alignItems: 'center' }}>
        <Text style={{ color: t.textFaint, fontSize: 14 }}>
          Sign out{profile?.email ? ` (${profile.email})` : ''}
        </Text>
      </Pressable>
    </Screen>
  );
}
