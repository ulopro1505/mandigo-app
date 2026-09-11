import { useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';

import { Badge, Card, EmptyState, PageHeader, Screen } from '@/components/ui';
import { fetchUpcomingEvents } from '@/lib/api';
import type { CalendarEvent } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { categoryColor, spacing, useTheme } from '@/theme';

function groupByDay(events: CalendarEvent[]) {
  const groups = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    const key = new Date(e.starts_at).toLocaleDateString([], {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups.entries()];
}

export default function CalendarScreen() {
  const t = useTheme();
  const [nonce, setNonce] = useState(0);
  const { data, loading, error } = useAsync(() => fetchUpcomingEvents(), [nonce]);

  const days = groupByDay(data ?? []);

  return (
    <Screen
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={() => setNonce((n) => n + 1)} tintColor={t.brand} />
      }
    >
      <PageHeader title="Calendar" subtitle="Everything scheduled, ahead of you." />

      {days.length === 0 ? (
        <EmptyState title="Nothing scheduled" message="Events assigned to you will show up here." />
      ) : (
        days.map(([day, events]) => (
          <View key={day} style={{ marginBottom: spacing.xl }}>
            <Text
              style={{
                color: t.textMuted,
                fontSize: 13,
                fontWeight: '600',
                textTransform: 'uppercase',
                letterSpacing: 0.6,
                marginBottom: spacing.md,
              }}
            >
              {day}
            </Text>
            <View style={{ gap: spacing.sm }}>
              {events.map((e) => (
                <Card key={e.id} accent={categoryColor[e.category]}>
                  <View style={{ flexDirection: 'row', gap: spacing.lg }}>
                    <Text style={{ color: t.brand, fontSize: 14, fontWeight: '700', width: 58 }}>
                      {e.all_day
                        ? 'All day'
                        : new Date(e.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: t.text, fontSize: 15, fontWeight: '600' }}>{e.title}</Text>
                      {e.location ? (
                        <Text style={{ color: t.textMuted, fontSize: 13, marginTop: 2 }}>{e.location}</Text>
                      ) : null}
                      <View style={{ marginTop: spacing.sm }}>
                        <Badge label={e.category} color={categoryColor[e.category]} />
                      </View>
                    </View>
                  </View>
                </Card>
              ))}
            </View>
          </View>
        ))
      )}

      {error ? <Text style={{ color: t.red }}>{error}</Text> : null}
    </Screen>
  );
}
