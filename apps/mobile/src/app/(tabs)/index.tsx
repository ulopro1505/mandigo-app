import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { Avatar } from '@/components/side-nav';
import {
  Button,
  Card,
  CheckCircle,
  Chip,
  Columns,
  EmptyState,
  ErrorText,
  IconTile,
  Metric,
  Ring,
  Screen,
  SectionTitle,
  Txt,
} from '@/components/ui';
import {
  fetchActiveDietPlan,
  fetchMealLogs,
  fetchMyPrograms,
  fetchRecentSessions,
  fetchTasks,
  setTaskStatus,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { WEEKDAYS, isoDayOfWeek, shortDate, todayIso, weekDates } from '@/lib/dates';
import {
  currentStreak,
  exerciseCount,
  programmesOn,
  statusIndex,
  type ProgramWithCount,
} from '@/lib/schedule';
import { useAsync } from '@/lib/useAsync';
import { font, palette, spacing, useLayout } from '@/theme';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Up late';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function TodayScreen() {
  const router = useRouter();
  const { wide } = useLayout();
  const { profile } = useAuth();
  const today = todayIso();
  const [nonce, setNonce] = useState(0);
  const bump = () => setNonce((n) => n + 1);

  const programs = useAsync(() => fetchMyPrograms(), [nonce]);
  const sessions = useAsync(() => fetchRecentSessions(60), [nonce]);
  const tasks = useAsync(() => fetchTasks({ date: today }), [today, nonce]);
  const plan = useAsync(() => fetchActiveDietPlan(), [nonce]);
  const meals = useAsync(() => fetchMealLogs(today), [today, nonce]);

  const list = (programs.data ?? []) as ProgramWithCount[];
  const statusOn = statusIndex(sessions.data ?? []);
  const todays = programmesOn(list, today);
  const featured = todays.find((p) => statusOn(p.id, today) !== 'completed') ?? todays[0];
  const week = weekDates(today);
  const scheduledDays = week.filter((d) => programmesOn(list, d).length > 0);
  const doneDays = scheduledDays.filter((d) =>
    programmesOn(list, d).some((p) => statusOn(p.id, d) === 'completed'),
  );
  const streak = currentStreak(sessions.data ?? [], today);

  const taskList = tasks.data ?? [];
  const tasksDone = taskList.filter((x) => x.status === 'completed').length;

  const kcalTarget = plan.data?.calories ?? null;
  // Same rule as the Nutrition tab: a logged meal is an eaten meal. Counting
  // differently here would show two calorie totals for one day.
  const kcalEaten = (meals.data ?? []).reduce((sum, m) => sum + (m.calories ?? 0), 0);

  const firstName = (profile?.full_name ?? '').trim().split(' ')[0];
  const dateLine = `${WEEKDAYS[isoDayOfWeek(today)]}, ${shortDate(today)}`;

  async function toggleTask(id: string, current: string) {
    await setTaskStatus(id, current === 'completed' ? 'not_started' : 'completed');
    bump();
  }

  const refreshing = programs.loading || tasks.loading;

  const header = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: wide ? spacing.xxl : spacing.xl,
      }}
    >
      <View style={{ flex: 1 }}>
        <Txt variant="overline" color={palette.textMuted}>
          {dateLine}
        </Txt>
        <Txt variant={wide ? 'display' : 'title'} style={{ marginTop: 6 }}>
          {greeting()}
          {firstName ? `, ${firstName}` : ''}
        </Txt>
      </View>
      {!wide ? (
        <Pressable onPress={() => router.push('/profile')} accessibilityLabel="Profile">
          <Avatar name={profile?.full_name ?? profile?.email ?? 'M'} size={42} />
        </Pressable>
      ) : null}
    </View>
  );

  const hero = (
    <WorkoutHero
      program={featured}
      status={featured ? statusOn(featured.id, today) : undefined}
      extra={todays.length - 1}
      onOpen={() => (featured ? router.push(`/workout/${featured.id}?date=${today}`) : router.push('/fitness'))}
    />
  );

  const weekCard = (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt variant="overline" color={palette.textMuted}>
          This week
        </Txt>
        <Txt variant="caption" color={palette.textMuted}>
          {doneDays.length} of {scheduledDays.length} sessions
        </Txt>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.lg }}>
        {week.map((date) => {
          const scheduled = programmesOn(list, date).length > 0;
          const done = programmesOn(list, date).some((p) => statusOn(p.id, date) === 'completed');
          const isToday = date === today;
          return (
            <View key={date} style={{ alignItems: 'center', gap: 8 }}>
              <Txt
                variant="caption"
                color={isToday ? palette.text : palette.textFaint}
                style={{ fontFamily: isToday ? font.bold : font.medium }}
              >
                {WEEKDAYS[isoDayOfWeek(date)].charAt(0)}
              </Txt>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: done ? palette.volt : 'transparent',
                  borderWidth: done ? 0 : 2,
                  borderColor: scheduled ? (isToday ? palette.volt : palette.surfaceHigh) : 'transparent',
                }}
              >
                {done ? (
                  <Ionicons name="checkmark" size={17} color={palette.voltText} />
                ) : (
                  <Txt
                    variant="caption"
                    color={scheduled ? palette.text : palette.textFaint}
                    style={{ fontFamily: font.bold }}
                  >
                    {Number(date.slice(8, 10))}
                  </Txt>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );

  const metrics = (
    <View style={{ flexDirection: 'row', gap: spacing.md }}>
      <Card style={{ flex: 1 }}>
        <IconTile name="flame" color={palette.coral} size={32} />
        <View style={{ marginTop: spacing.md }}>
          <Metric value={streak} unit={streak === 1 ? 'day' : 'days'} label="Streak" />
        </View>
      </Card>
      <Card style={{ flex: 1 }}>
        <IconTile name="checkmark-done" size={32} />
        <View style={{ marginTop: spacing.md }}>
          <Metric value={`${tasksDone}/${taskList.length}`} label="Tasks today" />
        </View>
      </Card>
    </View>
  );

  const nutritionCard = (
    <Card onPress={() => router.push('/nutrition')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <Ring value={kcalEaten} max={kcalTarget ?? 1} size={68} color={palette.coral}>
          <Ionicons name="restaurant" size={20} color={palette.coral} />
        </Ring>
        <View style={{ flex: 1 }}>
          <Txt variant="overline" color={palette.textMuted}>
            Nutrition
          </Txt>
          {kcalTarget ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 4 }}>
                <Txt variant="number" style={{ fontSize: 24 }}>
                  {Math.round(kcalEaten)}
                </Txt>
                <Txt variant="caption" color={palette.textMuted}>
                  / {kcalTarget} kcal
                </Txt>
              </View>
              <Txt variant="caption" color={palette.textMuted} numberOfLines={1}>
                {plan.data?.title}
              </Txt>
            </>
          ) : (
            <Txt variant="label" color={palette.textMuted} style={{ marginTop: 4 }}>
              Your coach has not set a plan yet
            </Txt>
          )}
        </View>
        <Ionicons name="chevron-forward" size={18} color={palette.textFaint} />
      </View>
    </Card>
  );

  const taskSection = (
    <View>
      <SectionTitle action="See all" onAction={() => router.push('/tasks')}>
        Today&apos;s tasks
      </SectionTitle>
      {taskList.length === 0 ? (
        <EmptyState icon="checkbox-outline" title="All clear" message="Nothing on your list for today." />
      ) : (
        <Card padded={false}>
          {taskList.map((task, i) => {
            const done = task.status === 'completed';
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
                <View style={{ flex: 1 }}>
                  <Txt
                    variant="label"
                    color={done ? palette.textFaint : palette.text}
                    style={{ textDecorationLine: done ? 'line-through' : 'none' }}
                  >
                    {task.title}
                  </Txt>
                  {task.source === 'assigned' ? (
                    <Txt variant="caption" color={palette.textMuted} style={{ marginTop: 2 }}>
                      From your coach
                    </Txt>
                  ) : null}
                </View>
                <CheckCircle
                  done={done}
                  label={`${task.title}, ${done ? 'done' : 'not done'}`}
                  onPress={() => toggleTask(task.id, task.status)}
                />
              </Pressable>
            );
          })}
        </Card>
      )}
    </View>
  );

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={bump} tintColor={palette.volt} />}>
      {header}

      {wide ? (
        <Columns ratio={[3, 2]}>
          <View style={{ gap: spacing.xl }}>
            {hero}
            {taskSection}
          </View>
          <View style={{ gap: spacing.lg }}>
            {weekCard}
            {metrics}
            {nutritionCard}
          </View>
        </Columns>
      ) : (
        <View style={{ gap: spacing.md }}>
          {hero}
          {weekCard}
          {metrics}
          {nutritionCard}
          {taskSection}
        </View>
      )}

      {programs.error ? <ErrorText>{programs.error}</ErrorText> : null}
    </Screen>
  );
}

/** The one thing to do today, as large as the screen allows. */
function WorkoutHero({
  program,
  status,
  extra,
  onOpen,
}: {
  program?: ProgramWithCount;
  status?: string;
  extra: number;
  onOpen: () => void;
}) {
  if (!program) {
    return (
      <Card style={{ padding: spacing.xl }}>
        <IconTile name="moon" color={palette.sky} size={44} />
        <Txt variant="title" style={{ marginTop: spacing.lg }}>
          Rest day
        </Txt>
        <Txt color={palette.textMuted} style={{ marginTop: spacing.xs }}>
          Nothing scheduled today. Recovery is part of the programme.
        </Txt>
        <Button
          label="See your week"
          variant="secondary"
          icon="calendar-outline"
          onPress={onOpen}
          style={{ marginTop: spacing.xl, alignSelf: 'flex-start' }}
        />
      </Card>
    );
  }

  const done = status === 'completed';
  const started = status === 'in_progress';

  return (
    <Card highlight={!done} style={{ padding: spacing.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt variant="overline" color={palette.volt}>
          Today&apos;s workout
        </Txt>
        {done ? <Chip label="Completed" solid /> : started ? <Chip label="In progress" color={palette.sun} /> : null}
      </View>

      <Txt variant="title" style={{ marginTop: spacing.md, fontSize: 30, lineHeight: 36 }}>
        {program.name}
      </Txt>
      {program.goal ? (
        <Txt color={palette.textMuted} style={{ marginTop: spacing.xs }}>
          {program.goal}
        </Txt>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.xl, marginTop: spacing.xl }}>
        <Metric value={exerciseCount(program)} label="Exercises" />
        {program.duration_minutes ? <Metric value={program.duration_minutes} unit="min" label="Duration" /> : null}
        <Metric value={program.difficulty.charAt(0).toUpperCase() + program.difficulty.slice(1)} label="Level" />
      </View>

      {program.target_muscles.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.lg }}>
          {program.target_muscles.slice(0, 4).map((m) => (
            <Chip key={m} label={m} />
          ))}
        </View>
      ) : null}

      <Button
        label={done ? 'Review workout' : started ? 'Continue workout' : 'Start workout'}
        icon={done ? 'eye-outline' : 'play'}
        variant={done ? 'secondary' : 'primary'}
        onPress={onOpen}
        style={{ marginTop: spacing.xl }}
      />
      {extra > 0 ? (
        <Txt variant="caption" color={palette.textMuted} style={{ marginTop: spacing.md, textAlign: 'center' }}>
          +{extra} more scheduled today
        </Txt>
      ) : null}

    </Card>
  );
}
