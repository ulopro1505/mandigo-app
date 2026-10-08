import { useState } from 'react';
import { RefreshControl, View } from 'react-native';

import { Avatar } from '@/components/side-nav';
import { Button, Card, Metric, Screen, Txt } from '@/components/ui';
import { fetchRecentSessions } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { shortDate, todayIso } from '@/lib/dates';
import { currentStreak } from '@/lib/schedule';
import { useAsync } from '@/lib/useAsync';
import { palette, spacing, useLayout } from '@/theme';

export default function ProfileScreen() {
  const { wide } = useLayout();
  const { profile, signOut } = useAuth();
  const [nonce, setNonce] = useState(0);
  const sessions = useAsync(() => fetchRecentSessions(365), [nonce]);

  const all = sessions.data ?? [];
  const completed = all.filter((s) => s.status === 'completed').length;
  const streak = currentStreak(all, todayIso());
  const name = profile?.full_name ?? profile?.email ?? 'Member';
  const since = profile?.created_at ? shortDate(profile.created_at.slice(0, 10)) : null;

  return (
    <Screen
      maxWidth={640}
      refreshControl={
        <RefreshControl refreshing={sessions.loading} onRefresh={() => setNonce((n) => n + 1)} tintColor={palette.volt} />
      }
    >
      <View style={{ alignItems: 'center', paddingTop: wide ? spacing.xl : spacing.lg }}>
        <Avatar name={name} size={88} />
        <Txt variant="title" style={{ marginTop: spacing.lg, textAlign: 'center' }}>
          {name}
        </Txt>
        {profile?.email && profile.full_name ? (
          <Txt color={palette.textMuted} style={{ marginTop: 4 }}>
            {profile.email}
          </Txt>
        ) : null}
        {since ? (
          <Txt variant="caption" color={palette.textFaint} style={{ marginTop: spacing.sm }}>
            Member since {since}
          </Txt>
        ) : null}
      </View>

      <Card style={{ marginTop: spacing.xxl, padding: spacing.xl }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          <Metric value={completed} label="Workouts done" />
          <View style={{ width: 1, backgroundColor: palette.border }} />
          <Metric value={streak} unit={streak === 1 ? 'day' : 'days'} label="Current streak" />
        </View>
      </Card>

      <Card style={{ marginTop: spacing.md }}>
        <Txt variant="overline" color={palette.textMuted}>
          Account
        </Txt>
        <Txt variant="caption" color={palette.textMuted} style={{ marginTop: spacing.sm, lineHeight: 18 }}>
          Your coach manages your programme, diet plan and sign-in details. Ask them if
          anything here needs changing.
        </Txt>
      </Card>

      <Button
        label="Sign out"
        icon="log-out-outline"
        variant="ghost"
        onPress={signOut}
        style={{ marginTop: spacing.xl }}
      />
    </Screen>
  );
}
