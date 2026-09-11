import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { radius, spacing, useTheme } from '@/theme';

export default function SignInScreen() {
  const t = useTheme();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const inputStyle = {
    backgroundColor: t.surface,
    borderColor: t.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    color: t.text,
    fontSize: 15,
    marginBottom: spacing.md,
  };

  async function submit() {
    setError(null);
    setNotice(null);

    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (mode === 'signUp' && password.length < 8) {
      setError('Use at least 8 characters for your password.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signIn') {
        await signIn(email.trim(), password);
      } else {
        await signUp(email.trim(), password, fullName.trim());
        // With email confirmation on, there is no session yet -- say so rather
        // than leaving the user on a screen that looks like it did nothing.
        setNotice('Account created. Check your email to confirm, then sign in.');
        setMode('signIn');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.xl }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ marginBottom: spacing.xxl }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: radius.md,
                backgroundColor: t.brand,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: spacing.lg,
              }}
            >
              <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>M</Text>
            </View>
            <Text style={{ color: t.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.8 }}>
              {mode === 'signIn' ? 'Welcome back' : 'Create your account'}
            </Text>
            <Text style={{ color: t.textMuted, fontSize: 15, marginTop: spacing.xs }}>
              Mandigo — your personal performance operating system.
            </Text>
          </View>

          {mode === 'signUp' ? (
            <TextInput
              style={inputStyle}
              placeholder="Full name"
              placeholderTextColor={t.textFaint}
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
            />
          ) : null}

          <TextInput
            style={inputStyle}
            placeholder="Email"
            placeholderTextColor={t.textFaint}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
          />
          <TextInput
            style={inputStyle}
            placeholder="Password"
            placeholderTextColor={t.textFaint}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
          />

          {error ? (
            <Text style={{ color: t.red, fontSize: 14, marginBottom: spacing.md }}>{error}</Text>
          ) : null}
          {notice ? (
            <Text style={{ color: t.green, fontSize: 14, marginBottom: spacing.md }}>{notice}</Text>
          ) : null}

          <Button
            label={mode === 'signIn' ? 'Sign in' : 'Create account'}
            onPress={submit}
            loading={busy}
          />

          <Pressable
            onPress={() => {
              setMode(mode === 'signIn' ? 'signUp' : 'signIn');
              setError(null);
              setNotice(null);
            }}
            style={{ marginTop: spacing.xl, alignItems: 'center' }}
          >
            <Text style={{ color: t.textMuted, fontSize: 14 }}>
              {mode === 'signIn' ? "Don't have an account? " : 'Already have an account? '}
              <Text style={{ color: t.brand, fontWeight: '600' }}>
                {mode === 'signIn' ? 'Sign up' : 'Sign in'}
              </Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
