import '../global.css';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { TouchableOpacity } from 'react-native';
import { Provider } from 'react-redux';
import { MobilePhoneShell } from '../components/web/MobilePhoneShell';
import { getLocalSessionUser, supabase } from '../lib/supabase';
import { store } from '../store';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { clearAuth, setAuth } from '../store/slices/authSlice';

function raceWithTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

function RootNavigation() {
  const dispatch = useAppDispatch();
  const { isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      const localUser = await getLocalSessionUser().catch(() => null);
      if (isMounted && localUser) {
        dispatch(setAuth({ localUser }));
      }

      const session = await raceWithTimeout(
        supabase.auth
          .getSession()
          .then(({ data }) => data?.session ?? null)
          .catch(() => null),
        1500,
        null
      );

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
    };

    void initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void getLocalSessionUser()
        .catch(() => null)
        .then((localUser) => {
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
      <MobilePhoneShell>
        <RootNavigation />
      </MobilePhoneShell>
    </Provider>
  );
}
