import '../global.css';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, TouchableOpacity, View } from 'react-native';
import { Provider } from 'react-redux';
import { getLocalSessionUser, supabase } from '../lib/supabase';
import { store } from '../store';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { clearAuth, setAuth } from '../store/slices/authSlice';

function RootNavigation() {
  const dispatch = useAppDispatch();
  const { isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    let isMounted = true;

    Promise.all([
      supabase.auth
        .getSession()
        .then(({ data }) => data.session)
        .catch(() => null),
      getLocalSessionUser().catch(() => null),
    ]).then(([session, localUser]) => {
      if (!isMounted) return;
      if (session || localUser) {
        dispatch(
          setAuth({
            user: session?.user ?? null,
            session: session ?? null,
            localUser,
          })
        );
      } else {
        dispatch(clearAuth());
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const localUser = await getLocalSessionUser().catch(() => null);
      if (!isMounted) return;
      if (session || localUser) {
        dispatch(
          setAuth({
            user: session?.user ?? null,
            session: session ?? null,
            localUser,
          })
        );
      } else {
        dispatch(clearAuth());
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [dispatch]);

  useEffect(() => {
    if (isLoading) return;
    const inProtectedGroup = segments[0] === '(admin)' || segments[0] === 'transaksi';
    if (!isAuthenticated && inProtectedGroup) {
      router.replace('/(auth)/sign-in');
    }
  }, [isAuthenticated, isLoading, segments, router]);

  if (isLoading) {
    return (
      <View className="flex-1 bg-white justify-center items-center">
        <ActivityIndicator size="large" color="#1F41BB" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen
        name="(admin)/home/index"
        options={{
          headerShown: true,
          title: 'Admin Home',
          headerRight: () => (
            <TouchableOpacity
              onPress={() => router.push('/(admin)/profile')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={{ marginRight: 8 }}
            >
              <MaterialCommunityIcons name="account-circle" size={26} color="#0A0A0A" />
            </TouchableOpacity>
          ),
        }}
      />
      <Stack.Screen
        name="(admin)/dompet/index"
        options={{
          headerShown: true,
          title: 'Kelola Dompet',
        }}
      />
      <Stack.Screen
        name="(admin)/profile/index"
        options={{
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="transaksi/form"
        options={{
          headerShown: true,
          title: 'Form Transaksi',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: '#F5F6FA' },
          headerTintColor: '#111827',
        }}
      />
    </Stack>
  );
}

export default function Layout() {
  return (
    <Provider store={store}>
      <RootNavigation />
    </Provider>
  );
}
