import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';

import { Badge, Card, EmptyState, PageHeader, Screen, SectionTitle, Stat } from '@/components/ui';
import { fetchMyPrograms, fetchRecentSessions } from '@/lib/api';
import {
  WEEKDAYS,
  isoDayOfWeek,
  shiftWeek,
  shortDate,
  todayIso,
  weekDates,
} from '@/lib/dates';
import type { Workout } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { radius, spacing, useTheme } from '@/theme';

type WithCount = Workout & { workout_exercises?: { count: number }[] };

export default function FitnessScreen() {
  const t = useTheme();
  const router = useRouter();
  const [nonce, setNonce] = useState(0);
  const [view, setView] = useState<'today' | 'week'>('today');
  const today = todayIso();
  // Which week the calendar shows. Starts on the current one.
  const [anchor, setAnchor] = useState(today);

  const { data, loading, error } = useAsync(() => fetchMyPrograms(), [nonce]);
  const sessions = useAsync(() => fetchRecentSessions(), [nonce]);
  const programs = (data ?? []) as WithCount[];

  /* Completion is per programme per day: the same weekly programme is finished
     on Monday and unfinished again the following Monday, so the key has to
     carry the date. */
  const statusByKey = new Map(
    (sessions.data ?? []).map((s) => [`${s.workout_id}|${s.scheduled_for}`, s.status]),
  );
  const statusOn = (workoutId: string, date: string) => statusByKey.get(`${workoutId}|${date}`);

  /** What the member trains on one date: anything pinned to that exact day,
   *  plus the weekly repeats that land on it. */
  function programmesOn(date: string) {
    const dow = isoDayOfWeek(date);
    return programs.filter((p) => p.scheduled_date === date || p.day_of_week === dow);
  }

  const todays = programmesOn(today);
  const unscheduled = programs.filter((p) => p.day_of_week == null && p.scheduled_date == null);
  const days = weekDates(anchor);

  const count = (p: WithCount) => p.workout_exercises?.[0]?.count ?? 0;

  function ProgramCard({
    p,
    featured = false,
    date,
  }: {
    p: WithCount;
    featured?: boolean;
    date?: string;
  }) {
    const state = date ? statusOn(p.id, date) : undefined;
    return (
      <Card accent={featured ? t.brand : undefined} onPress={() => router.push(`/workout/${p.id}`)}>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={{
                color: t.text,
                fontSize: featured ? 20 : 16,
                fontWeight: '700',
                letterSpacing: -0.3,
              }}
            >
              {p.name}
            </Text>
            <Text style={{ color: t.textMuted, fontSize: 14, marginTop: 4 }}>
              {p.type} · {p.duration_minutes ?? '—'} min
            </Text>
            {featured && p.goal ? (
              <Text style={{ color: t.textFaint, fontSize: 13, marginTop: spacing.sm }}>
                {p.goal}
              </Text>
            ) : null}
            {p.target_muscles.length > 0 ? (
              <Text style={{ color: t.textFaint, fontSize: 13, marginTop: spacing.xs }}>
                {p.target_muscles.join(' · ')}
              </Text>
            ) : null}
          </View>
          <Ionicons name="barbell" size={featured ? 28 : 22} color={t.brand} />
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg, flexWrap: 'wrap' }}>
          {state === 'completed' ? <Badge label="Done" color={t.green} /> : null}
          {state === 'in_progress' ? <Badge label="In progress" color={t.amber} /> : null}
          <Badge label={p.difficulty} color={t.blue} />
          <Badge label={`${count(p)} exercises`} color={t.brand} />
        </View>
      </Card>
    );
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => setNonce((n) => n + 1)}
          tintColor={t.brand}
        />
      }
    >
      <PageHeader
        title="Training"
        subtitle="Only what your coach prescribed for you — nothing else."
      />

      <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' }}>
        <Stat label="Your programmes" value={String(programs.length)} hint="assigned" />
        <Stat
          label="Done this week"
          value={String(
            days.filter((d) => programmesOn(d).some((p) => statusOn(p.id, d) === 'completed'))
              .length,
          )}
          hint={`of ${days.filter((d) => programmesOn(d).length > 0).length} sessions`}
        />
      </View>

      {/* Today / week switch */}
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: t.surfaceRaised,
          borderRadius: radius.md,
          padding: 3,
          marginTop: spacing.xl,
        }}
      >
        {(['today', 'week'] as const).map((mode) => (
          <Pressable
            key={mode}
            onPress={() => {
              setView(mode);
              if (mode === 'week') setAnchor(today);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === mode }}
            style={{
              flex: 1,
              paddingVertical: spacing.sm + 2,
              borderRadius: radius.sm,
              alignItems: 'center',
              backgroundColor: view === mode ? t.surface : 'transparent',
            }}
          >
            <Text
              style={{
                color: view === mode ? t.text : t.textMuted,
                fontSize: 14,
                fontWeight: '600',
              }}
            >
              {mode === 'today' ? 'Today' : 'Calendar'}
            </Text>
          </Pressable>
        ))}
      </View>

      {view === 'today' ? (
        <>
          <SectionTitle>
            {WEEKDAYS[isoDayOfWeek(today)]} · {shortDate(today)}
          </SectionTitle>

          {todays.length === 0 ? (
            <Card>
              <View style={{ alignItems: 'center', paddingVertical: spacing.lg }}>
                <Ionicons name="moon-outline" size={26} color={t.textFaint} />
                <Text
                  style={{ color: t.text, fontSize: 16, fontWeight: '600', marginTop: spacing.md }}
                >
                  Rest day
                </Text>
                <Text style={{ color: t.textMuted, fontSize: 13, marginTop: 4 }}>
                  Nothing scheduled for today.
                </Text>
              </View>
            </Card>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {todays.map((p, i) => (
                <ProgramCard key={p.id} p={p} featured={i === 0} date={today} />
              ))}
            </View>
          )}

          {unscheduled.length > 0 ? (
            <>
              <SectionTitle>Anytime</SectionTitle>
              <View style={{ gap: spacing.sm }}>
                {unscheduled.map((p) => (
                  <ProgramCard key={p.id} p={p} />
                ))}
              </View>
            </>
          ) : null}
        </>
      ) : (
        <>
          {/* Week strip: any week of any year, a box per day. */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: spacing.xl,
              marginBottom: spacing.md,
            }}
          >
            <Pressable
              onPress={() => setAnchor((a) => shiftWeek(a, -1))}
              accessibilityLabel="Previous week"
              hitSlop={10}
              style={{ padding: spacing.sm }}
            >
              <Ionicons name="chevron-back" size={20} color={t.textMuted} />
            </Pressable>

            <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>
              {shortDate(days[0])} – {shortDate(days[6])}
            </Text>

            <Pressable
              onPress={() => setAnchor((a) => shiftWeek(a, 1))}
              accessibilityLabel="Next week"
              hitSlop={10}
              style={{ padding: spacing.sm }}
            >
              <Ionicons name="chevron-forward" size={20} color={t.textMuted} />
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', gap: 4, marginBottom: spacing.lg }}>
            {days.map((date) => {
              const isToday = date === today;
              const has = programmesOn(date).length > 0;

              return (
                <View
                  key={date}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    paddingVertical: spacing.sm,
                    borderRadius: radius.sm,
                    backgroundColor: isToday ? t.brand : t.surfaceRaised,
                  }}
                >
                  <Text
                    style={{
                      color: isToday ? t.brandText : t.textMuted,
                      fontSize: 10,
                      fontWeight: '600',
                    }}
                  >
                    {WEEKDAYS[isoDayOfWeek(date)].slice(0, 3)}
                  </Text>
                  <Text
                    style={{
                      color: isToday ? t.brandText : t.text,
                      fontSize: 15,
                      fontWeight: '700',
                      marginTop: 2,
                    }}
                  >
                    {fromIsoDay(date)}
                  </Text>
                  <View
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 2,
                      marginTop: 4,
                      backgroundColor: has ? (isToday ? t.brandText : t.brand) : 'transparent',
                    }}
                  />
                </View>
              );
            })}
          </View>

          {/* Every day gets a row, so a rest day is as visible as a training day
              and the week reads as a plan rather than a list. */}
          <View style={{ gap: spacing.sm }}>
            {days.map((date) => {
              const onThisDay = programmesOn(date);
              const isToday = date === today;

              return (
                <Card key={date} accent={isToday ? t.brand : undefined}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text
                      style={{ color: isToday ? t.brand : t.text, fontSize: 14, fontWeight: '700' }}
                    >
                      {WEEKDAYS[isoDayOfWeek(date)]}
                    </Text>
                    <Text style={{ color: t.textFaint, fontSize: 12 }}>{shortDate(date)}</Text>
                    {isToday ? (
                      <View
                        style={{
                          backgroundColor: t.accent,
                          paddingHorizontal: spacing.sm,
                          paddingVertical: 2,
                          borderRadius: radius.pill,
                        }}
                      >
                        <Text style={{ color: t.accentText, fontSize: 11, fontWeight: '700' }}>
                          Today
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {onThisDay.length === 0 ? (
                    <Text style={{ color: t.textFaint, fontSize: 13, marginTop: spacing.sm }}>
                      Rest day
                    </Text>
                  ) : (
                    <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
                      {onThisDay.map((p) => (
                        <Pressable
                          key={p.id}
                          onPress={() => router.push(`/workout/${p.id}`)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.md,
                            backgroundColor: t.surfaceRaised,
                            borderRadius: radius.md,
                            padding: spacing.md,
                          }}
                        >
                          <Ionicons
                            name={
                              statusOn(p.id, date) === 'completed'
                                ? 'checkmark-circle'
                                : 'barbell-outline'
                            }
                            size={18}
                            color={statusOn(p.id, date) === 'completed' ? t.green : t.brand}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: t.text, fontSize: 14, fontWeight: '600' }}>
                              {p.name}
                            </Text>
                            <Text style={{ color: t.textMuted, fontSize: 12, marginTop: 2 }}>
                              {statusOn(p.id, date) === 'completed'
                                ? 'Done'
                                : statusOn(p.id, date) === 'in_progress'
                                  ? 'In progress'
                                  : `${count(p)} exercises`}
                              {p.duration_minutes ? ` · ${p.duration_minutes} min` : ''}
                            </Text>
                          </View>
                          <Ionicons name="chevron-forward" size={16} color={t.textFaint} />
                        </Pressable>
                      ))}
                    </View>
                  )}
                </Card>
              );
            })}
          </View>
        </>
      )}

      {programs.length === 0 && !loading ? (
        <View style={{ marginTop: spacing.lg }}>
          <EmptyState
            title="Nothing assigned yet"
            message="When your coach builds a programme for you it appears here, with every set and rep."
          />
        </View>
      ) : null}

      {error ? <Text style={{ color: t.red, marginTop: spacing.lg }}>{error}</Text> : null}
    </Screen>
  );
}

/** Day number out of a YYYY-MM-DD string, for the week strip. */
function fromIsoDay(value: string): number {
  return Number(value.slice(8, 10));
}
