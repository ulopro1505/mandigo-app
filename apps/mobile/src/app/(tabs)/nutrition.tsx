import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';

import { Badge, Card, EmptyState, PageHeader, ProgressBar, Screen, SectionTitle } from '@/components/ui';
import {
  addHydration,
  fetchActiveDietPlan,
  fetchHydration,
  fetchMealLogs,
  fetchMealTemplates,
  fetchNutritionTarget,
  logMeal,
  setMealLogCompleted,
  today,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAsync } from '@/lib/useAsync';
import { radius, spacing, useTheme } from '@/theme';

function MacroRow({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
        <Text style={{ color: t.textMuted, fontSize: 13 }}>{label}</Text>
        <Text style={{ color: t.text, fontSize: 13, fontWeight: '600' }}>
          {Math.round(value)} / {Math.round(target)}
        </Text>
      </View>
      <ProgressBar value={value} max={target} color={color} />
    </View>
  );
}

export default function NutritionScreen() {
  const t = useTheme();
  const { session } = useAuth();
  const date = today();
  const [nonce, setNonce] = useState(0);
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

  // The coach's diet plan wins when it sets macros, then any explicit target
  // row, then the schema defaults. Otherwise the member would see one set of
  // numbers in their plan and a different set on the progress bars.
  const fallback = { calories: 2500, protein_g: 180, carbs_g: 300, fats_g: 75, water_ml: 3000 };
  const base = target.data ?? fallback;
  const dietPlan = plan.data;
  const goal = {
    ...base,
    calories: dietPlan?.calories ?? base.calories,
    protein_g: dietPlan?.protein_g ?? base.protein_g,
    carbs_g: dietPlan?.carbs_g ?? base.carbs_g,
    fats_g: dietPlan?.fats_g ?? base.fats_g,
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={logs.loading} onRefresh={bump} tintColor={t.brand} />}>
      <PageHeader title="Nutrition" subtitle="Your plan from your coach, plus what you have eaten today." />

      {dietPlan ? (
        <>
          <SectionTitle>Your plan</SectionTitle>
          <Card accent={t.green}>
            <Text style={{ color: t.text, fontSize: 18, fontWeight: '700', letterSpacing: -0.3 }}>
              {dietPlan.title}
            </Text>
            {dietPlan.starts_on ? (
              <Text style={{ color: t.textFaint, fontSize: 12, marginTop: 2 }}>
                From {dietPlan.starts_on}
                {dietPlan.ends_on ? ` to ${dietPlan.ends_on}` : ''}
              </Text>
            ) : null}

            {dietPlan.calories ? (
              <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg }}>
                {[
                  ['kcal', dietPlan.calories],
                  ['P', dietPlan.protein_g],
                  ['C', dietPlan.carbs_g],
                  ['F', dietPlan.fats_g],
                ].map(([label, value]) => (
                  <View
                    key={String(label)}
                    style={{
                      flex: 1,
                      backgroundColor: t.surfaceRaised,
                      borderRadius: radius.md,
                      paddingVertical: spacing.sm,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>
                      {value ?? '—'}
                    </Text>
                    <Text style={{ color: t.textMuted, fontSize: 11, marginTop: 2 }}>{label}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {dietPlan.body ? (
              <Text
                style={{
                  color: t.textMuted,
                  fontSize: 14,
                  lineHeight: 21,
                  marginTop: spacing.lg,
                }}
              >
                {dietPlan.body}
              </Text>
            ) : null}
          </Card>
        </>
      ) : null}

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ color: t.textMuted, fontSize: 13 }}>Calories consumed</Text>
            <Text style={{ color: t.text, fontSize: 30, fontWeight: '700', marginTop: 2 }}>
              {Math.round(totals.calories)}
            </Text>
            <Text style={{ color: t.textFaint, fontSize: 12 }}>
              {Math.max(0, Math.round(Number(goal.calories) - totals.calories))} remaining
            </Text>
          </View>
          <Ionicons name="flame-outline" size={28} color={t.green} />
        </View>

        <MacroRow label="Protein" value={totals.protein} target={Number(goal.protein_g)} color={t.brand} />
        <MacroRow label="Carbs" value={totals.carbs} target={Number(goal.carbs_g)} color={t.blue} />
        <MacroRow label="Fats" value={totals.fats} target={Number(goal.fats_g)} color={t.amber} />
      </Card>

      <SectionTitle>Hydration</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm }}>
          <Text style={{ color: t.textMuted, fontSize: 13 }}>Water</Text>
          <Text style={{ color: t.text, fontSize: 13, fontWeight: '600' }}>
            {water.data ?? 0} / {goal.water_ml} ml
          </Text>
        </View>
        <ProgressBar value={water.data ?? 0} max={Number(goal.water_ml)} color={t.blue} />
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg }}>
          {[250, 500, 750].map((ml) => (
            <Pressable
              key={ml}
              onPress={async () => {
                if (!session) return;
                await addHydration(session.user.id, ml, date);
                bump();
              }}
              style={{
                flex: 1,
                backgroundColor: t.surfaceRaised,
                borderRadius: 12,
                paddingVertical: 12,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: t.blue, fontWeight: '600', fontSize: 14 }}>+{ml} ml</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <SectionTitle>Today&apos;s Meals</SectionTitle>
      {meals.length === 0 ? (
        <EmptyState title="No meals logged" message="Add one from your meal plan below." />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {meals.map((m) => (
            <Card key={m.id}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Pressable
                  hitSlop={10}
                  onPress={async () => {
                    await setMealLogCompleted(m.id, !m.is_completed);
                    bump();
                  }}
                >
                  <Ionicons
                    name={m.is_completed ? 'checkmark-circle' : 'ellipse-outline'}
                    size={24}
                    color={m.is_completed ? t.green : t.textFaint}
                  />
                </Pressable>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontSize: 15, fontWeight: '600' }}>
                    {m.meal?.name ?? 'Meal'}
                  </Text>
                  <Text style={{ color: t.textMuted, fontSize: 13, marginTop: 2 }}>
                    {m.calories ?? 0} kcal · P{Math.round(Number(m.protein_g ?? 0))} C
                    {Math.round(Number(m.carbs_g ?? 0))} F{Math.round(Number(m.fats_g ?? 0))}
                  </Text>
                </View>
                <Badge label={m.slot.replace('_', ' ')} color={t.green} />
              </View>
            </Card>
          ))}
        </View>
      )}

      <SectionTitle>Meal Plan</SectionTitle>
      {(templates.data ?? []).length === 0 ? (
        <EmptyState title="No recipes yet" message="Run supabase/seed.sql to load the starter meal templates." />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {(templates.data ?? []).map((meal) => (
            <Card key={meal.id}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontSize: 15, fontWeight: '600' }}>{meal.name}</Text>
                  <Text style={{ color: t.textMuted, fontSize: 13, marginTop: 2 }}>
                    {meal.calories ?? 0} kcal · {meal.prep_minutes ?? '—'} min prep
                  </Text>
                </View>
                <Pressable
                  onPress={async () => {
                    if (!session) return;
                    await logMeal(session.user.id, meal, 'lunch', date);
                    bump();
                  }}
                  style={{ backgroundColor: t.green + '22', borderRadius: 10, padding: 10 }}
                >
                  <Ionicons name="add" size={18} color={t.green} />
                </Pressable>
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
