import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import {
  Card,
  Chip,
  Columns,
  EmptyState,
  ErrorText,
  IconTile,
  PageHeader,
  ProgressBar,
  Ring,
  Screen,
  SectionTitle,
  Txt,
} from '@/components/ui';
import {
  addHydration,
  fetchActiveDietPlan,
  fetchHydration,
  fetchMealLogs,
  fetchMealTemplates,
  fetchNutritionTarget,
  logMeal,
  today,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { shortDate } from '@/lib/dates';
import type { Meal } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { font, palette, radius, spacing, useLayout } from '@/theme';

const MACROS = [
  { key: 'protein', label: 'Protein', color: palette.coral },
  { key: 'carbs', label: 'Carbs', color: palette.sky },
  { key: 'fats', label: 'Fats', color: palette.sun },
] as const;

export default function NutritionScreen() {
  const { wide } = useLayout();
  const { session } = useAuth();
  const date = today();
  const [nonce, setNonce] = useState(0);
  const [planOpen, setPlanOpen] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const bump = () => setNonce((n) => n + 1);

  const logs = useAsync(() => fetchMealLogs(date), [date, nonce]);
  const target = useAsync(() => fetchNutritionTarget(date), [date, nonce]);
  const water = useAsync(() => fetchHydration(date), [date, nonce]);
  const templates = useAsync(() => fetchMealTemplates(), []);
  const plan = useAsync(() => fetchActiveDietPlan(), [nonce]);

  const meals = logs.data ?? [];
  const totals = meals.reduce(
    (acc, m) => ({
      calories: acc.calories + (m.calories ?? 0),
      protein: acc.protein + Number(m.protein_g ?? 0),
      carbs: acc.carbs + Number(m.carbs_g ?? 0),
      fats: acc.fats + Number(m.fats_g ?? 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fats: 0 },
  );

  // The coach's plan wins when it sets macros, then an explicit target row,
  // then the schema defaults -- so the member never sees one set of numbers in
  // their plan and another on the bars.
  const base = target.data ?? { calories: 2500, protein_g: 180, carbs_g: 300, fats_g: 75, water_ml: 3000 };
  const dietPlan = plan.data;
  const goal = {
    calories: Number(dietPlan?.calories ?? base.calories),
    protein: Number(dietPlan?.protein_g ?? base.protein_g),
    carbs: Number(dietPlan?.carbs_g ?? base.carbs_g),
    fats: Number(dietPlan?.fats_g ?? base.fats_g),
    water: Number(base.water_ml),
  };
  const remaining = Math.max(0, Math.round(goal.calories - totals.calories));

  async function add(meal: Meal) {
    if (!session) return;
    setAdding(meal.id);
    try {
      await logMeal(session.user.id, meal, 'lunch', date);
      bump();
    } finally {
      setAdding(null);
    }
  }

  async function drink(ml: number) {
    if (!session) return;
    await addHydration(session.user.id, ml, date);
    bump();
  }

  const calories = (
    <Card style={{ padding: spacing.xl }}>
      <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'center', gap: spacing.xl }}>
        <Ring value={totals.calories} max={goal.calories} size={wide ? 168 : 176} stroke={13} color={palette.coral}>
          <Txt variant="number" style={{ fontSize: 38, lineHeight: 42 }}>
            {Math.round(totals.calories)}
          </Txt>
          <Txt variant="caption" color={palette.textMuted}>
            of {goal.calories} kcal
          </Txt>
        </Ring>

        <View style={{ flex: wide ? 1 : undefined, alignSelf: 'stretch', gap: spacing.lg }}>
          <View style={{ alignItems: wide ? 'flex-start' : 'center' }}>
            <Txt variant="heading">{remaining > 0 ? `${remaining} kcal left` : 'Target reached'}</Txt>
          </View>
          {MACROS.map((m) => {
            const value = totals[m.key];
            const max = goal[m.key];
            return (
              <View key={m.key}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: m.color }} />
                    <Txt variant="label">{m.label}</Txt>
                  </View>
                  <Txt variant="label" color={palette.textMuted}>
                    {Math.round(value)} / {Math.round(max)} g
                  </Txt>
                </View>
                <ProgressBar value={value} max={max} color={m.color} />
              </View>
            );
          })}
        </View>
      </View>
    </Card>
  );

  const planCard = dietPlan ? (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <IconTile name="document-text" color={palette.coral} />
        <View style={{ flex: 1 }}>
          <Txt variant="overline" color={palette.coral}>
            Plan from your coach
          </Txt>
          <Txt variant="heading" style={{ marginTop: 2 }}>
            {dietPlan.title}
          </Txt>
        </View>
      </View>
      {dietPlan.starts_on ? (
        <Txt variant="caption" color={palette.textMuted} style={{ marginTop: spacing.md }}>
          {shortDate(dietPlan.starts_on)}
          {dietPlan.ends_on ? ` – ${shortDate(dietPlan.ends_on)}` : ' onwards'}
        </Txt>
      ) : null}
      {dietPlan.body ? (
        <>
          <View
            style={{
              marginTop: spacing.lg,
              backgroundColor: palette.surfaceRaised,
              borderRadius: radius.md,
              padding: spacing.lg,
            }}
          >
            <Txt color={palette.text} numberOfLines={planOpen ? undefined : 8} style={{ lineHeight: 23 }}>
              {dietPlan.body}
            </Txt>
          </View>
          <Pressable onPress={() => setPlanOpen((o) => !o)} style={{ marginTop: spacing.md }} hitSlop={8}>
            <Txt variant="label" color={palette.coral}>
              {planOpen ? 'Show less' : 'Read the full plan'}
            </Txt>
          </Pressable>
        </>
      ) : null}
    </Card>
  ) : null;

  const waterCard = (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <IconTile name="water" color={palette.sky} />
        <View style={{ flex: 1 }}>
          <Txt variant="overline" color={palette.textMuted}>
            Water
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 2 }}>
            <Txt variant="number" style={{ fontSize: 24 }}>
              {((water.data ?? 0) / 1000).toFixed(1)}
            </Txt>
            <Txt variant="caption" color={palette.textMuted}>
              / {(goal.water / 1000).toFixed(1)} L
            </Txt>
          </View>
        </View>
      </View>
      <View style={{ marginTop: spacing.lg }}>
        <ProgressBar value={water.data ?? 0} max={goal.water} color={palette.sky} height={8} />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg }}>
        {[250, 500, 750].map((ml) => (
          <Pressable
            key={ml}
            onPress={() => drink(ml)}
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: palette.surfaceRaised,
              borderRadius: radius.pill,
              paddingVertical: 11,
              alignItems: 'center',
              transform: [{ scale: pressed ? 0.96 : 1 }],
            })}
          >
            <Txt variant="label" color={palette.sky}>
              +{ml} ml
            </Txt>
          </Pressable>
        ))}
      </View>
    </Card>
  );

  const mealsToday = (
    <View>
      <SectionTitle>Eaten today</SectionTitle>
      {meals.length === 0 ? (
        <EmptyState icon="restaurant-outline" title="Nothing logged yet" message="Add a meal below as you eat it." />
      ) : (
        <Card padded={false}>
          {meals.map((m, i) => (
            <View
              key={m.id}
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
                <Txt variant="label">{m.meal?.name ?? 'Meal'}</Txt>
                <Txt variant="caption" color={palette.textMuted} style={{ marginTop: 2 }}>
                  P {Math.round(Number(m.protein_g ?? 0))} · C {Math.round(Number(m.carbs_g ?? 0))} · F{' '}
                  {Math.round(Number(m.fats_g ?? 0))}
                </Txt>
              </View>
              <Txt variant="label" style={{ fontFamily: font.bold }}>
                {m.calories ?? 0} kcal
              </Txt>
            </View>
          ))}
        </Card>
      )}
    </View>
  );

  const addMeal = (
    <View>
      <SectionTitle>Add a meal</SectionTitle>
      {(templates.data ?? []).length === 0 ? (
        <EmptyState icon="book-outline" title="No recipes yet" message="Your coach has not added any meals to choose from." />
      ) : (
        <Card padded={false}>
          {(templates.data ?? []).map((meal, i) => (
            <View
              key={meal.id}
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
                <Txt variant="label">{meal.name}</Txt>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                  <Chip label={`${meal.calories ?? 0} kcal`} />
                  {meal.prep_minutes ? <Chip label={`${meal.prep_minutes} min`} /> : null}
                </View>
              </View>
              <Pressable
                onPress={() => add(meal)}
                disabled={adding === meal.id}
                accessibilityLabel={`Log ${meal.name}`}
                style={({ pressed }) => ({
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: palette.volt,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: adding === meal.id ? 0.5 : 1,
                  transform: [{ scale: pressed ? 0.9 : 1 }],
                })}
              >
                <Ionicons name="add" size={22} color={palette.voltText} />
              </Pressable>
            </View>
          ))}
        </Card>
      )}
    </View>
  );

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={logs.loading} onRefresh={bump} tintColor={palette.volt} />}
    >
      <PageHeader overline="Nutrition" title="Today's fuel" subtitle={`${shortDate(date)} · tap + as you eat`} />

      {wide ? (
        <Columns ratio={[3, 2]}>
          <View style={{ gap: spacing.lg }}>
            {calories}
            {planCard}
          </View>
          <View style={{ gap: spacing.lg }}>
            {waterCard}
            {mealsToday}
            {addMeal}
          </View>
        </Columns>
      ) : (
        <View style={{ gap: spacing.md }}>
          {calories}
          {planCard}
          {waterCard}
          {mealsToday}
          {addMeal}
        </View>
      )}

      {logs.error ? <ErrorText>{logs.error}</ErrorText> : null}
    </Screen>
  );
}
