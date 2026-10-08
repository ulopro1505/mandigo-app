import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Logo } from '@/components/side-nav';
import { Button, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { font, palette, radius, spacing, useLayout } from '@/theme';

export default function SignInScreen() {
  const { wide } = useLayout();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
        // With email confirmation on there is no session yet -- say so rather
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

  const form = (
    <View style={{ width: '100%', maxWidth: 400, alignSelf: 'center' }}>
      {!wide ? (
        <View style={{ marginBottom: spacing.xxl }}>
          <Logo size={48} />
        </View>
      ) : null}

      <Txt variant={wide ? 'display' : 'title'}>{mode === 'signIn' ? 'Welcome back' : 'Create your account'}</Txt>
      <Txt color={palette.textMuted} style={{ marginTop: spacing.sm, marginBottom: spacing.xxl }}>
        {mode === 'signIn' ? 'Sign in to see what your coach planned for today.' : 'Your coach will set up your programme.'}
      </Txt>

      {mode === 'signUp' ? (
        <Field label="Full name">
          <Input value={fullName} onChangeText={setFullName} placeholder="Ada Lovelace" autoCapitalize="words" />
        </Field>
      ) : null}

      <Field label="Email">
        <Input
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
        />
      </Field>

      <Field label="Password">
        <View>
          <Input
            value={password}
            onChangeText={setPassword}
            placeholder={mode === 'signUp' ? 'At least 8 characters' : 'Your password'}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            onSubmitEditing={submit}
            returnKeyType="go"
          />
          <Pressable
            onPress={() => setShowPassword((s) => !s)}
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            hitSlop={8}
            style={{ position: 'absolute', right: 16, top: 0, bottom: 0, justifyContent: 'center' }}
          >
            <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={palette.textMuted} />
          </Pressable>
        </View>
      </Field>

      {error ? (
        <Message icon="alert-circle" color={palette.red}>
          {error}
        </Message>
      ) : null}
      {notice ? (
        <Message icon="checkmark-circle" color={palette.volt}>
          {notice}
        </Message>
      ) : null}

      <Button
        label={mode === 'signIn' ? 'Sign in' : 'Create account'}
        onPress={submit}
        loading={busy}
        style={{ marginTop: spacing.md }}
      />

      <Pressable
        onPress={() => {
          setMode(mode === 'signIn' ? 'signUp' : 'signIn');
          setError(null);
          setNotice(null);
        }}
        style={{ marginTop: spacing.xl, alignItems: 'center' }}
      >
        <Txt variant="label" color={palette.textMuted}>
          {mode === 'signIn' ? 'New here? ' : 'Already have an account? '}
          <Txt variant="label" color={palette.volt}>
            {mode === 'signIn' ? 'Create an account' : 'Sign in'}
          </Txt>
        </Txt>
      </Pressable>
    </View>
  );

  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: palette.bg }}>
        <View
          style={{
            flex: 1,
            backgroundColor: palette.volt,
            padding: spacing.xxxl,
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor: palette.voltText,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Txt style={{ fontFamily: font.heavy, fontSize: 20 }} color={palette.volt}>
                M
              </Txt>
            </View>
            <Txt variant="heading" color={palette.voltText}>
              Mandigo
            </Txt>
          </View>

          <View style={{ maxWidth: 520 }}>
            <Txt
              color={palette.voltText}
              style={{ fontFamily: font.heavy, fontSize: 56, lineHeight: 58, letterSpacing: -2.4 }}
            >
              Train with a plan.{'\n'}Not a guess.
            </Txt>
            <Txt color={palette.voltText} style={{ marginTop: spacing.xl, fontSize: 17, lineHeight: 26, opacity: 0.75 }}>
              Your coach builds every session, set by set. You show up, tick it off, and they see it the moment you do.
            </Txt>
          </View>

          <Txt variant="caption" color={palette.voltText} style={{ opacity: 0.6 }}>
            mandigo.fit
          </Txt>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.xxxl }}
          keyboardShouldPersistTaps="handled"
        >
          {form}
        </ScrollView>
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.xl }}
          keyboardShouldPersistTaps="handled"
        >
          {form}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Txt variant="label" color={palette.textMuted} style={{ marginBottom: spacing.sm }}>
        {label}
      </Txt>
      {children}
    </View>
  );
}

function Input(props: React.ComponentProps<typeof TextInput>) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={palette.textFaint}
      {...props}
      onFocus={(e) => {
        setFocused(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        props.onBlur?.(e);
      }}
      style={{
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: focused ? palette.volt : palette.border,
        borderRadius: radius.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: 15,
        color: palette.text,
        fontFamily: font.medium,
        fontSize: 15,
        // Removes the browser's default focus ring; the border carries focus.
        ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
      }}
    />
  );
}

function Message({
  icon,
  color,
  children,
}: {
  icon: 'alert-circle' | 'checkmark-circle';
  color: string;
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: spacing.sm,
        alignItems: 'flex-start',
        backgroundColor: color + '1A',
        borderRadius: radius.md,
        padding: spacing.md,
        marginBottom: spacing.md,
      }}
    >
      <Ionicons name={icon} size={18} color={color} />
      <Txt variant="label" color={color} style={{ flex: 1 }}>
        {children}
      </Txt>
    </View>
  );
}
