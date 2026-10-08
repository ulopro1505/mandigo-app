import { useState } from 'react';
import { RefreshControl, View } from 'react-native';

import { Card, Chip, EmptyState, ErrorText, PageHeader, Screen, Txt } from '@/components/ui';
import { fetchUpcomingEvents } from '@/lib/api';
import type { CalendarEvent } from '@/lib/types';
import { useAsync } from '@/lib/useAsync';
import { categoryColor, palette, spacing } from '@/theme';

function groupByDay(events: CalendarEvent[]) {
  const groups = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    const key = new Date(e.starts_at).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups.entries()];
}

export default function CalendarScreen() {
  const [nonce, setNonce] = useState(0);
  const { data, loading, error } = useAsync(() => fetchUpcomingEvents(), [nonce]);
  const days = groupByDay(data ?? []);

  return (
    <Screen
      maxWidth={760}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={() => setNonce((n) => n + 1)} tintColor={palette.volt} />
      }
    >
      <PageHeader overline="Calendar" title="Coming up" />

      {days.length === 0 ? (
        <EmptyState icon="calendar-outline" title="Nothing scheduled" message="Events assigned to you will show up here." />
      ) : (
        days.map(([day, events]) => (
          <View key={day} style={{ marginBottom: spacing.xl, gap: spacing.sm }}>
            <Txt variant="overline" color={palette.textMuted}>
              {day}
            </Txt>
            {events.map((e) => (
              <Card key={e.id}>
                <View style={{ flexDirection: 'row', gap: spacing.lg }}>
                  <Txt variant="label" color={palette.volt} style={{ width: 58 }}>
                    {e.all_day
                      ? 'All day'
                      : new Date(e.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </Txt>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Txt variant="label">{e.title}</Txt>
                    {e.location ? (
                      <Txt variant="caption" color={palette.textMuted}>
                        {e.location}
                      </Txt>
                    ) : null}
                    <Chip label={e.category} color={categoryColor[e.category]} />
                  </View>
                </View>
              </Card>
            ))}
          </View>
        ))
      )}

      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
