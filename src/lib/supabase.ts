import { AppState, Platform } from 'react-native';
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Prevent "@supabase/realtime-js" from throwing on Node.js < 22 during Expo Router web SSR
if (typeof globalThis.WebSocket === 'undefined') {
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = class {};
}

const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'placeholder-publishable-key';

export const isSupabaseConfigured =
  Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL) &&
  !supabaseUrl.includes('project-anda.supabase.co') &&
  !supabaseUrl.includes('your-project-id.supabase.co') &&
  !supabaseUrl.includes('placeholder.supabase.co');

async function withTimeout<T>(promise: PromiseLike<T>, ms = 4000): Promise<T | null> {
  return Promise.race([
    Promise.resolve(promise).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export interface LocalUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  password: string;
}

export interface DompetItem {
  id?: number | string;
  userId?: string;
  user_id?: string;
  name: string;
  balance: number;
  cardBackground?: string;
  cardbackground?: string;
  cardColor?: string;
  cardcolor?: string;
  is_primary?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface TransactionItem {
  id?: string | number;
  user_id?: string | null;
  dompet_id: string | number;
  wallet_name?: string;
  type: 'in' | 'out';
  amount: number;
  method: string;
  note?: string | null;
  transaction_at: string;
  receipt_name?: string | null;
  receipt_local_uri?: string | null;
  dompet?: { name?: string } | null;
  created_at?: string;
}

const REGISTERED_USERS_KEY = '@uts_registered_users';
const CURRENT_SESSION_KEY = '@uts_current_user';
const LOCAL_DOMPET_KEY = '@uts_dompet_items';
const LOCAL_TRANSAKSI_KEY = '@uts_transaksi_items';

export async function saveRegisteredUser(user: Omit<LocalUser, 'id'>): Promise<LocalUser> {
  const normalizedEmail = user.email.trim().toLowerCase();
  const raw = await AsyncStorage.getItem(REGISTERED_USERS_KEY);
  const users: LocalUser[] = raw ? JSON.parse(raw) : [];
  const existingIndex = users.findIndex(
    (u) =>
      (normalizedEmail && u.email.toLowerCase() === normalizedEmail) ||
      (user.phone && u.phone === user.phone.trim())
  );
  const savedUser: LocalUser = {
    id: existingIndex >= 0 ? users[existingIndex].id : `user-${Date.now()}`,
    name: user.name.trim(),
    email: normalizedEmail,
    phone: user.phone ? user.phone.trim() : undefined,
    password: user.password,
  };

  if (existingIndex >= 0) {
    users[existingIndex] = savedUser;
  } else {
    users.push(savedUser);
  }

  await AsyncStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(users));
  return savedUser;
}

export async function verifyRegisteredUser(
  identifier: string,
  password: string
): Promise<LocalUser | null> {
  const normalized = identifier.trim().toLowerCase();
  const raw = await AsyncStorage.getItem(REGISTERED_USERS_KEY);
  const users: LocalUser[] = raw ? JSON.parse(raw) : [];
  const found = users.find(
    (u) =>
      (u.email.toLowerCase() === normalized || (u.phone && u.phone === normalized)) &&
      u.password === password
  );
  if (found) {
    await AsyncStorage.setItem(CURRENT_SESSION_KEY, JSON.stringify(found));
    return found;
  }
  return null;
}

export async function getLocalSessionUser(): Promise<LocalUser | null> {
  const raw = await AsyncStorage.getItem(CURRENT_SESSION_KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function clearLocalSessionUser(): Promise<void> {
  await AsyncStorage.removeItem(CURRENT_SESSION_KEY);
}

function normalizeDompet(row: any): DompetItem {
  return {
    id: row.id,
    userId: row.userId ?? row.user_id ?? '',
    user_id: row.user_id ?? row.userId ?? '',
    name: row.name || 'Dompet Utama',
    balance: Number(row.balance) || 0,
    cardBackground: row.cardBackground ?? row.cardbackground ?? 'indigo',
    cardbackground: row.cardbackground ?? row.cardBackground ?? 'indigo',
    cardColor: row.cardColor ?? row.cardcolor ?? '#FFFFFF',
    cardcolor: row.cardcolor ?? row.cardColor ?? '#FFFFFF',
    is_primary: Boolean(row.is_primary),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// ==========================================
// CRUD Dompet Helpers (Supabase + Local fallback)
// Sesuai panduan: https://satalesmana.github.io/blog/supabase/
// ==========================================

export async function insertDompet(item: DompetItem): Promise<{ data: DompetItem[] | null; error: any }> {
  const ownerId = item.user_id || item.userId || '';
  const bg = item.cardbackground || item.cardBackground || 'indigo';
  const color = item.cardcolor || item.cardColor || '#FFFFFF';

  if (isSupabaseConfigured) {
    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ownerId);
      if (isUuid) {
        const snakeRes = await withTimeout(
          supabase
            .from('dompet')
            .insert([
              {
                user_id: ownerId,
                name: item.name,
                balance: item.balance,
                cardbackground: bg,
                cardcolor: color,
              },
            ])
            .select()
        );

        if (snakeRes && !snakeRes.error && snakeRes.data) {
          return { data: snakeRes.data.map(normalizeDompet), error: null };
        }
      }

      const res = await withTimeout(
        supabase
          .from('dompet')
          .insert([
            {
              userId: ownerId,
              name: item.name,
              balance: item.balance,
              cardBackground: bg,
              cardColor: color,
            },
          ])
          .select()
      );

      if (res && !res.error && res.data) {
        return { data: res.data.map(normalizeDompet), error: null };
      }
      console.warn('Supabase insert dompet fallback ke lokal:', res?.error);
    } catch (err) {
      console.warn('Supabase insert dompet exception, fallback ke lokal:', err);
    }
  }

  // Local fallback storage
  const raw = await AsyncStorage.getItem(LOCAL_DOMPET_KEY);
  const list: DompetItem[] = raw ? JSON.parse(raw) : [];
  const newItem: DompetItem = normalizeDompet({
    ...item,
    userId: ownerId,
    user_id: ownerId,
    cardBackground: bg,
    cardbackground: bg,
    cardColor: color,
    cardcolor: color,
    id: `local-${Date.now()}`,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  list.unshift(newItem);
  await AsyncStorage.setItem(LOCAL_DOMPET_KEY, JSON.stringify(list));
  return { data: [newItem], error: null };
}

export async function getDompetList(userId?: string): Promise<{ data: DompetItem[] | null; error: any }> {
  const remoteRows: DompetItem[] = [];

  if (isSupabaseConfigured) {
    try {
      const res = await withTimeout(
        supabase
          .from('dompet')
          .select('*')
          .order('balance', { ascending: false })
      );

      if (res && !res.error && Array.isArray(res.data)) {
        const normalized = res.data.map(normalizeDompet);
        const filtered = userId
          ? normalized.filter((d) => !d.userId || d.userId === userId || d.user_id === userId)
          : normalized;
        remoteRows.push(...filtered);
      }
    } catch (err) {
      console.warn('Supabase get dompet error, fallback to local:', err);
    }
  }

  const raw = await AsyncStorage.getItem(LOCAL_DOMPET_KEY);
  const localList: DompetItem[] = raw ? JSON.parse(raw).map(normalizeDompet) : [];
  const filteredLocal = userId
    ? localList.filter((i) => i.userId === userId || i.user_id === userId)
    : localList;

  const seenIds = new Set(remoteRows.map((d) => String(d.id)));
  const merged = [...remoteRows, ...filteredLocal.filter((l) => !seenIds.has(String(l.id)))];
  merged.sort((a, b) => b.balance - a.balance);
  return { data: merged, error: null };
}

export async function updateDompetBalance(
  id: number | string,
  newBalance: number,
  userId?: string
): Promise<{ error: any }> {
  const safeBalance = Math.max(0, Math.floor(newBalance));
  const idStr = String(id);
  const isLocalId = idStr.startsWith('local-') || idStr.startsWith('default-');

  if (isSupabaseConfigured && !isLocalId) {
    try {
      const queryId = /^\d+$/.test(idStr) ? Number(idStr) : idStr;
      await withTimeout(supabase.from('dompet').update({ balance: safeBalance }).eq('id', queryId));
    } catch (err) {
      console.warn('Supabase update saldo fallback:', err);
    }
  }

  const raw = await AsyncStorage.getItem(LOCAL_DOMPET_KEY);
  const list: DompetItem[] = raw ? JSON.parse(raw) : [];
  const updated = list.map((item) =>
    String(item.id) === idStr
      ? { ...item, balance: safeBalance, updated_at: new Date().toISOString() }
      : item
  );
  await AsyncStorage.setItem(LOCAL_DOMPET_KEY, JSON.stringify(updated));

  if (userId) {
    try {
      const activeKey = `@uts_active_wallet_${userId}`;
      const activeRaw = await AsyncStorage.getItem(activeKey);
      if (activeRaw) {
        const parsed = JSON.parse(activeRaw);
        if (!parsed.id || String(parsed.id) === idStr) {
          parsed.balance = safeBalance;
          await AsyncStorage.setItem(activeKey, JSON.stringify(parsed));
        }
      }
    } catch {
      // ignore local active cache sync issue
    }
  }

  return { error: null };
}

export async function deleteDompet(id: number | string): Promise<{ error: any }> {
  const idStr = String(id);
  if (isSupabaseConfigured && !idStr.startsWith('local-')) {
    try {
      const queryId = /^\d+$/.test(idStr) ? Number(idStr) : idStr;
      await withTimeout(supabase.from('dompet').delete().eq('id', queryId));
    } catch (err) {
      console.warn('Supabase delete error:', err);
    }
  }

  const raw = await AsyncStorage.getItem(LOCAL_DOMPET_KEY);
  let list: DompetItem[] = raw ? JSON.parse(raw) : [];
  list = list.filter((i) => String(i.id) !== idStr);
  await AsyncStorage.setItem(LOCAL_DOMPET_KEY, JSON.stringify(list));
  return { error: null };
}

// ==========================================
// CRUD Transaksi Helpers (Supabase + Local fallback)
// ==========================================

export async function insertTransaksi(
  tx: TransactionItem
): Promise<{ data: TransactionItem | null; syncedRemote: boolean; error: any }> {
  let syncedRemote = false;
  let savedRow: TransactionItem | null = null;
  const dompetIdStr = String(tx.dompet_id);
  const isRemoteDompet = !dompetIdStr.startsWith('local-') && !dompetIdStr.startsWith('default-');
  const isUuidUser = Boolean(
    tx.user_id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tx.user_id)
  );

  if (isSupabaseConfigured && isRemoteDompet && isUuidUser) {
    try {
      const dompetIdVal = /^\d+$/.test(dompetIdStr) ? Number(dompetIdStr) : dompetIdStr;
      const res = await withTimeout(
        supabase
          .from('transaksi')
          .insert([
            {
              user_id: tx.user_id,
              dompet_id: dompetIdVal,
              type: tx.type,
              amount: tx.amount,
              method: tx.method,
              note: tx.note ?? null,
              transaction_at: tx.transaction_at,
              receipt_name: tx.receipt_name ?? null,
            },
          ])
          .select()
          .single()
      );

      if (res && !res.error && res.data) {
        syncedRemote = true;
        savedRow = {
          ...res.data,
          wallet_name: tx.wallet_name,
          receipt_local_uri: tx.receipt_local_uri ?? null,
        };
      } else if (res?.error) {
        console.warn('Supabase insert transaksi fallback lokal:', res.error.message);
      }
    } catch (err) {
      console.warn('Supabase insert transaksi exception, fallback lokal:', err);
    }
  }

  const localRecord: TransactionItem = savedRow ?? {
    ...tx,
    id: `tx-${Date.now()}`,
    created_at: new Date().toISOString(),
  };

  if (!syncedRemote) {
    const raw = await AsyncStorage.getItem(LOCAL_TRANSAKSI_KEY);
    const list: TransactionItem[] = raw ? JSON.parse(raw) : [];
    list.unshift(localRecord);
    await AsyncStorage.setItem(LOCAL_TRANSAKSI_KEY, JSON.stringify(list));
  }

  return { data: localRecord, syncedRemote, error: null };
}

export async function getTodayTransaksi(
  userId?: string | null
): Promise<{ data: TransactionItem[]; error: any }> {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const remoteList: TransactionItem[] = [];

  if (isSupabaseConfigured) {
    try {
      const res = await withTimeout(
        supabase
          .from('transaksi')
          .select('*, dompet(name)')
          .gte('transaction_at', startOfDay.toISOString())
          .order('transaction_at', { ascending: false })
      );

      if (res && !res.error && Array.isArray(res.data)) {
        remoteList.push(
          ...(userId
            ? res.data.filter((t: any) => !t.user_id || t.user_id === userId)
            : res.data)
        );
      }
    } catch (err) {
      console.warn('Supabase get transaksi fallback lokal:', err);
    }
  }

  const raw = await AsyncStorage.getItem(LOCAL_TRANSAKSI_KEY);
  const localAll: TransactionItem[] = raw ? JSON.parse(raw) : [];
  const startMs = startOfDay.getTime();
  const localToday = localAll.filter((t) => {
    const tMs = new Date(t.transaction_at).getTime();
    const matchesUser = !userId || !t.user_id || t.user_id === userId;
    return matchesUser && !Number.isNaN(tMs) && tMs >= startMs;
  });

  const seen = new Set(remoteList.map((r) => String(r.id)));
  const merged = [...remoteList, ...localToday.filter((l) => !seen.has(String(l.id)))];
  merged.sort(
    (a, b) => new Date(b.transaction_at).getTime() - new Date(a.transaction_at).getTime()
  );

  return { data: merged, error: null };
}

// Tells Supabase Auth to continuously refresh the session automatically
// if the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
