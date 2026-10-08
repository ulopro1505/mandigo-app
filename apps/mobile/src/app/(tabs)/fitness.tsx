import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import {
  Card,
  Chip,
  Columns,
  EmptyState,
  ErrorText,
  IconTile,
  Metric,
  PageHeader,
  Ring,
  Screen,
  SectionTitle,
  Segmented,
  Txt,
} from '@/components/ui';
import { fetchMyPrograms, fetchRecentSessions } from '@/lib/api';
import { WEEKDAYS, isoDayOfWeek, shiftWeek, shortDate, todayIso, weekDates } from '@/lib/dates';
import {
  currentStreak,
  exerciseCount,
  programmesOn,
  statusIndex,
  type ProgramWithCount,
} from '@/lib/schedule';
import type { SessionStatus } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { font, palette, radius, spacing, useLayout } from '@/theme';

export default function TrainingScreen() {
  const router = useRouter();
  const { wide } = useLayout();
  const today = todayIso();
  const [nonce, setNonce] = useState(0);
  const [view, setView] = useState<'today' | 'week'>('today');
  const [anchor, setAnchor] = useState(today);

  const programs = useAsync(() => fetchMyPrograms(), [nonce]);
  const sessions = useAsync(() => fetchRecentSessions(60), [nonce]);

  const list = (programs.data ?? []) as ProgramWithCount[];
  const statusOn = statusIndex(sessions.data ?? []);
  const todays = programmesOn(list, today);
  const anytime = list.filter((p) => p.day_of_week == null && p.scheduled_date == null);
  const days = weekDates(anchor);
  const thisWeek = weekDates(today);
  const scheduled = thisWeek.filter((d) => programmesOn(list, d).length > 0);
  const finished = scheduled.filter((d) => programmesOn(list, d).some((p) => statusOn(p.id, d) === 'completed'));
  const streak = currentStreak(sessions.data ?? [], today);
  // The day travels with the link: progress is recorded against the day the
  // programme is scheduled for, not whichever day the member happens to open it.
  const open = (id: string, date?: string) => router.push(date ? `/workout/${id}?date=${date}` : `/workout/${id}`);

  const todayView = (
    <View style={{ gap: spacing.md }}>
      <Txt variant="overline" color={palette.textMuted}>
        {WEEKDAYS[isoDayOfWeek(today)]} · {shortDate(today)}
      </Txt>
      {todays.length === 0 ? (
        <EmptyState
          icon="moon-outline"
          title="Rest day"
          message="Nothing scheduled today. Check the week to see what is coming."
        />
      ) : (
        todays.map((p) => (
          <ProgramCard key={p.id} program={p} status={statusOn(p.id, today)} onPress={() => open(p.id, today)} large />
        ))
      )}

      {anytime.length > 0 ? (
        <>
          <SectionTitle>Anytime</SectionTitle>
          {anytime.map((p) => (
            <ProgramCard key={p.id} program={p} onPress={() => open(p.id)} />
          ))}
        </>
      ) : null}
    </View>
  );

  const weekView = (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <WeekArrow icon="chevron-back" label="Previous week" onPress={() => setAnchor((a) => shiftWeek(a, -1))} />
        <Pressable onPress={() => setAnchor(today)} accessibilityLabel="Back to this week">
          <Txt variant="label">
            {shortDate(days[0])} – {shortDate(days[6])}
          </Txt>
        </Pressable>
        <WeekArrow icon="chevron-forward" label="Next week" onPress={() => setAnchor((a) => shiftWeek(a, 1))} />
      </View>

      {days.map((date) => {
        const onDay = programmesOn(list, date);
        const isToday = date === today;
        return (
          <View key={date} style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ width: 48, alignItems: 'center', paddingTop: 14 }}>
              <Txt variant="caption" color={isToday ? palette.volt : palette.textFaint} style={{ fontFamily: font.bold }}>
                {WEEKDAYS[isoDayOfWeek(date)].slice(0, 3).toUpperCase()}
              </Txt>
              <Txt variant="heading" color={isToday ? palette.volt : palette.text} style={{ marginTop: 2 }}>
                {Number(date.slice(8, 10))}
              </Txt>
            </View>
            <View style={{ flex: 1, gap: spacing.sm }}>
              {onDay.length === 0 ? (
                <View
                  style={{
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderColor: palette.border,
                    paddingVertical: 18,
                    paddingHorizontal: 18,
                  }}
                >
                  <Txt variant="label" color={palette.textFaint}>
                    Rest
                  </Txt>
                </View>
              ) : (
                onDay.map((p) => (
                  <ProgramCard key={p.id} program={p} status={statusOn(p.id, date)} onPress={() => open(p.id, date)} />
                ))
              )}
            </View>
          </View>
        );
      })}
    </View>
  );

  const summary = (
    <Card style={{ padding: spacing.xl }}>
      <Txt variant="overline" color={palette.textMuted}>
        This week
      </Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xl, marginTop: spacing.lg }}>
        <Ring value={finished.length} max={Math.max(scheduled.length, 1)} size={96} stroke={9}>
          <Txt variant="number" style={{ fontSize: 24 }}>
            {finished.length}/{scheduled.length}
          </Txt>
        </Ring>
        <View style={{ gap: spacing.lg }}>
          <Metric value={streak} unit={streak === 1 ? 'day' : 'days'} label="Current streak" />
          <Metric value={list.length} label="Programmes assigned" />
        </View>
      </View>
    </Card>
  );

  return (
    <Screen
      refreshControl={
        <RefreshControl refreshing={programs.loading} onRefresh={() => setNonce((n) => n + 1)} tintColor={palette.volt} />
      }
    >
      <PageHeader overline="Training" title="Your programme" subtitle="Only what your coach prescribed for you." />

      {list.length === 0 && !programs.loading ? (
        <EmptyState
          icon="barbell-outline"
          title="Nothing assigned yet"
          message="When your coach builds a programme for you, it appears here with every set and rep."
        />
      ) : wide ? (
        <Columns ratio={[3, 2]}>
          <View style={{ gap: spacing.lg }}>
            <Segmented
              value={view}
              onChange={(v) => {
                setView(v);
                setAnchor(today);
              }}
              options={[
                { value: 'today', label: 'Today' },
                { value: 'week', label: 'Week' },
              ]}
            />
            {view === 'today' ? todayView : weekView}
          </View>
          {summary}
        </Columns>
      ) : (
        <View style={{ gap: spacing.lg }}>
          {summary}
          <Segmented
            value={view}
            onChange={(v) => {
              setView(v);
              setAnchor(today);
            }}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'week', label: 'Week' },
            ]}
          />
          {view === 'today' ? todayView : weekView}
        </View>
      )}

      {programs.error ? <ErrorText>{programs.error}</ErrorText> : null}
    </Screen>
  );
}

function WeekArrow({ icon, label, onPress }: { icon: 'chevron-back' | 'chevron-forward'; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={8}
      style={{
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={icon} size={18} color={palette.text} />
    </Pressable>
  );
}

/** One programme as a tappable row. The overline carries the type, the
 *  title carries the name, the footer carries the numbers. */
export function ProgramCard({
  program,
  status,
  onPress,
  large,
}: {
  program: ProgramWithCount;
  status?: SessionStatus;
  onPress: () => void;
  large?: boolean;
}) {
  const done = status === 'completed';
  return (
    <Card onPress={onPress} highlight={large && !done}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <IconTile name={done ? 'checkmark' : 'barbell'} color={done ? palette.volt : palette.text} size={large ? 48 : 42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt variant="overline" color={palette.volt}>
            {program.type}
          </Txt>
          <Txt variant="heading" numberOfLines={1} style={{ marginTop: 2, fontSize: large ? 20 : 17 }}>
            {program.name}
          </Txt>
          <Txt variant="caption" color={palette.textMuted} style={{ marginTop: 3 }}>
            {exerciseCount(program)} exercises
            {program.duration_minutes ? ` · ${program.duration_minutes} min` : ''}
          </Txt>
        </View>
        {done ? (
          <Chip label="Done" solid />
        ) : status === 'in_progress' ? (
          <Chip label="In progress" color={palette.sun} />
        ) : (
          <Ionicons name="chevron-forward" size={18} color={palette.textFaint} />
        )}
      </View>
    </Card>
  );
}
