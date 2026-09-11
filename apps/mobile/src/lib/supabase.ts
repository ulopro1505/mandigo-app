import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import 'react-native-url-polyfill/auto';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase credentials. Copy .env.example to .env and fill in ' +
      'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then restart with `npx expo start -c`.',
  );
}

// Expo prerenders web builds in Node, where there is no window and therefore no
// storage to read a session from. Touching AsyncStorage there crashes the build.
const isServer = typeof window === 'undefined';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // On web, supabase-js defaults to localStorage, which is what we want.
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    persistSession: !isServer,
    autoRefreshToken: !isServer,
    // There is no URL to parse a session from in a native app.
    detectSessionInUrl: Platform.OS === 'web' && !isServer,
  },
});
