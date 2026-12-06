import 'react-native-url-polyfill/auto';
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  type TextStyle,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  Modal,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { Feather, Ionicons, MaterialCommunityIcons, FontAwesome } from '@expo/vector-icons';
import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  supabase,
  getLocalSessionUser,
  clearLocalSessionUser,
  LocalUser,
  DompetItem,
  TransactionItem,
  insertDompet,
  getDompetList,
  getTodayTransaksi,
} from '../lib/supabase';
import { getReceiptSignedUrl } from '../lib/receiptStorage';
import { notifyAlert } from '../lib/alert';
import { LoadingUI } from '../components/configuration/LoadingUI';
import { TransactionList } from '../components';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { clearAuth } from '../store/slices/authSlice';

interface CardDesign {
  id: string;
  name: string;
  bgPrimary: string;
  bgSecondary: string;
  swatchColor: string;
}

interface AccentOption {
  id: string;
  label: string;
  subtitle: string;
  dotColor: string;
  textColor: string;
}

const CARD_DESIGNS: CardDesign[] = [
  {
    id: 'indigo',
    name: 'Indigo Royale',
    bgPrimary: '#2c2572',
    bgSecondary: '#1f1954',
    swatchColor: '#29226b',
  },
  {
    id: 'emerald',
    name: 'Emerald Forest',
    bgPrimary: '#087f5b',
    bgSecondary: '#065f46',
    swatchColor: '#077756',
  },
  {
    id: 'sunset',
    name: 'Sunset Amber',
    bgPrimary: '#ee7b11',
    bgSecondary: '#d9630b',
    swatchColor: '#ee7b11',
  },
  {
    id: 'midnight',
    name: 'Midnight Dark',
    bgPrimary: '#0f172a',
    bgSecondary: '#090d16',
    swatchColor: '#0c1322',
  },
  {
    id: 'ocean',
    name: 'Ocean Azure',
    bgPrimary: '#1582d8',
    bgSecondary: '#0e67b3',
    swatchColor: '#1684db',
  },
];

const ACCENT_OPTIONS: AccentOption[] = [
  {
    id: 'white',
    label: 'Putih',
    subtitle: 'Putih Cerah',
    dotColor: '#ffffff',
    textColor: '#ffffff',
  },
  {
    id: 'gold',
    label: 'Gold',
    subtitle: 'Emas Mewah',
    dotColor: '#facc15',
    textColor: '#fde047',
  },
  {
    id: 'silver',
    label: 'Silver',
    subtitle: 'Perak Elegan',
    dotColor: '#cbd5e1',
    textColor: '#e2e8f0',
  },
  {
    id: 'cyan',
    label: 'Cyan',
    subtitle: 'Biru Muda',
    dotColor: '#38bdf8',
    textColor: '#67e8f9',
  },
];

const WALLET_PRESETS = ['Harian', 'Tabungan', 'Belanja', 'Bisnis', 'Darurat'];

function formatRupiah(value: number): string {
  if (!value || isNaN(value)) return '0';
  return Math.max(0, Math.floor(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatTanggalHarian(isoStr: string): string {
  const d = new Date(isoStr);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `Hari ini, ${hh}:${mm}`;
}

export default function Index() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const authState = useAppSelector((state) => state.auth);
  const [localUser, setLocalUser] = useState<LocalUser | null>(authState.localUser);
  const [initializing, setInitializing] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingAction, setLoadingAction] = useState<{
    visible: boolean;
    message: string;
  }>({ visible: false, message: '' });

  const [currentView, setCurrentView] = useState<'input' | 'dashboard'>('input');
  const [activeWallet, setActiveWallet] = useState<{
    id?: string | number;
    name: string;
    balance: number;
    design: CardDesign;
    accent: AccentOption;
  }>({
    name: 'Dompet Utama',
    balance: 0,
    design: CARD_DESIGNS[0],
    accent: ACCENT_OPTIONS[0],
  });

  // Wallet Form State
  const [walletName, setWalletName] = useState('Dompet Utama');
  const [balance, setBalance] = useState<number>(0);
  const [selectedDesignId, setSelectedDesignId] = useState<string>('indigo');
  const [selectedAccentId, setSelectedAccentId] = useState<string>('white');
  const [notification, setNotification] = useState<{
    message: string;
    type: 'error' | 'success';
  } | null>(null);

  const [savedDompets, setSavedDompets] = useState<DompetItem[]>([]);
  const [todayTransactions, setTodayTransactions] = useState<TransactionItem[]>([]);
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);

  const currentUserId =
    authState.user?.id || authState.localUser?.id || localUser?.id || '';

  const loadWalletAndTransactions = useCallback(async (uid: string) => {
    try {
      const [{ data }, { data: txList }, savedActiveRaw] = await Promise.all([
        getDompetList(uid || undefined),
        getTodayTransaksi(uid || undefined),
        uid ? AsyncStorage.getItem(`@uts_active_wallet_${uid}`) : Promise.resolve(null),
      ]);

      const dompetRows = data ?? [];
      setSavedDompets(dompetRows);
      setTodayTransactions(txList ?? []);

      if (savedActiveRaw) {
        const parsed = JSON.parse(savedActiveRaw);
        const dbMatch = dompetRows.find(
          (d) =>
            (parsed.id && String(d.id) === String(parsed.id)) ||
            d.name.toLowerCase() === String(parsed.name || '').toLowerCase()
        );
        const matchedDesign =
          CARD_DESIGNS.find(
            (d) =>
              d.id === parsed.design?.id ||
              d.bgPrimary === parsed.design?.bgPrimary ||
              d.id === dbMatch?.cardbackground ||
              d.bgPrimary === dbMatch?.cardBackground
          ) || CARD_DESIGNS[0];
        const matchedAccent =
          ACCENT_OPTIONS.find(
            (a) => a.id === parsed.accent?.id || a.textColor === dbMatch?.cardColor
          ) || ACCENT_OPTIONS[0];

        setActiveWallet({
          id: dbMatch?.id ?? parsed.id,
          name: dbMatch?.name || parsed.name || 'Dompet Utama',
          balance: dbMatch ? Number(dbMatch.balance) || 0 : Number(parsed.balance) || 0,
          design: matchedDesign,
          accent: matchedAccent,
        });
        setCurrentView('dashboard');
      } else if (dompetRows.length > 0) {
        const first = dompetRows[0];
        const matchedDesign =
          CARD_DESIGNS.find(
            (d) => d.bgPrimary === first.cardBackground || d.id === first.cardbackground
          ) || CARD_DESIGNS[0];
        const matchedAccent =
          ACCENT_OPTIONS.find(
            (a) => a.textColor === first.cardColor || a.dotColor === first.cardcolor
          ) || ACCENT_OPTIONS[0];
        setActiveWallet({
          id: first.id,
          name: first.name,
          balance: Number(first.balance) || 0,
          design: matchedDesign,
          accent: matchedAccent,
        });
        setCurrentView('dashboard');
      }
    } catch (err) {
      console.warn('Error loading dashboard data:', err);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    getLocalSessionUser()
      .then(async (storedUser) => {
        if (!isMounted) return;
        setLocalUser(storedUser);
        const uid = authState.user?.id || storedUser?.id || '';
        if (uid || authState.isAuthenticated) {
          await loadWalletAndTransactions(uid);
        }
      })
      .finally(() => {
        if (isMounted) setInitializing(false);
      });

    return () => {
      isMounted = false;
    };
  }, [authState.user?.id, authState.isAuthenticated, loadWalletAndTransactions]);

  useFocusEffect(
    useCallback(() => {
      if (authState.isAuthenticated || localUser) {
        void loadWalletAndTransactions(currentUserId);
      }
    }, [authState.isAuthenticated, localUser, currentUserId, loadWalletAndTransactions])
  );

  const totalCombinedSaldo = useMemo(() => {
    if (savedDompets.length === 0) return activeWallet.balance;
    return savedDompets.reduce((acc, item) => acc + (Number(item.balance) || 0), 0);
  }, [savedDompets, activeWallet.balance]);

  if (initializing) {
    return <LoadingUI visible={true} fullScreen={true} message="Memuat dashboard dompet..." />;
  }

  if (!authState.isAuthenticated && !localUser) {
    return <Redirect href="/(auth)/welcome" />;
  }

  const effectiveUserId = currentUserId || 'guest-user';
  const selectedDesign =
    CARD_DESIGNS.find((d) => d.id === selectedDesignId) || CARD_DESIGNS[0];
  const selectedAccent =
    ACCENT_OPTIONS.find((a) => a.id === selectedAccentId) || ACCENT_OPTIONS[0];

  function handleBalanceTextChange(text: string) {
    const digitsOnly = text.replace(/[^0-9]/g, '');
    const numericValue = digitsOnly ? parseInt(digitsOnly, 10) : 0;
    setBalance(numericValue);
  }

  function handleQuickAddBalance(amount: number) {
    setBalance((prev) => prev + amount);
  }

  async function handleSaveWallet() {
    setNotification(null);
    if (!walletName.trim()) {
      setNotification({
        message: 'Nama Dompet wajib diisi!',
        type: 'error',
      });
      notifyAlert('Peringatan', 'Nama Dompet wajib diisi!');
      return;
    }

    setLoadingAction({ visible: true, message: 'Menyimpan dompet ke Supabase...' });

    const { data: inserted } = await insertDompet({
      userId: effectiveUserId,
      user_id: effectiveUserId,
      name: walletName.trim(),
      balance: balance,
      cardBackground: selectedDesign.bgPrimary,
      cardbackground: selectedDesign.id,
      cardColor: selectedAccent.textColor,
      cardcolor: selectedAccent.textColor,
    });

    const newWalletData = {
      id: inserted?.[0]?.id,
      name: walletName.trim(),
      balance: balance,
      design: selectedDesign,
      accent: selectedAccent,
    };

    await AsyncStorage.setItem(
      `@uts_active_wallet_${effectiveUserId}`,
      JSON.stringify(newWalletData)
    );

    setActiveWallet(newWalletData);
    await loadWalletAndTransactions(effectiveUserId);
    setLoadingAction({ visible: false, message: '' });
    setCurrentView('dashboard');
  }

  async function handleCancelOrBack() {
    setLoadingAction({ visible: true, message: 'Keluar dari sesi...' });
    await new Promise((resolve) => setTimeout(resolve, 400));
    await clearLocalSessionUser();
    await supabase.auth.signOut().catch(() => {});
    setLocalUser(null);
    dispatch(clearAuth());
    setLoadingAction({ visible: false, message: '' });
    router.replace('/(auth)/sign-in');
  }

  async function handleRefreshDashboard() {
    setRefreshing(true);
    await loadWalletAndTransactions(effectiveUserId);
    setRefreshing(false);
  }

  async function handleOpenTxDetail(tx: TransactionItem) {
    setSelectedTx(tx);
    setReceiptPreviewUrl(tx.receipt_local_uri ?? null);
    if (!tx.receipt_local_uri && tx.receipt_name) {
      const signed = await getReceiptSignedUrl(tx.receipt_name);
      if (signed) setReceiptPreviewUrl(signed);
    }
  }

  // ==========================================
  // VIEW: DASHBOARD DOMPET UTAMA (STYLE 27 + FITUR MATERI LENGKAP)
  // ==========================================
  if (currentView === 'dashboard') {
    return (
      <SafeAreaView className="flex-1 bg-slate-50">
        <LoadingUI visible={loadingAction.visible} message={loadingAction.message} />

        {/* Top Header Dashboard Resmi */}
        <View className="flex-row items-center justify-between px-5 py-3.5 bg-white border-b border-slate-100">
          <View className="flex-row items-center flex-1 mr-2">
            <View className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 items-center justify-center mr-2.5">
              <Ionicons name="wallet" size={17} color="#4f46e5" />
            </View>
            <View className="flex-1">
              <Text numberOfLines={1} className="text-[16px] font-extrabold text-[#0f172a]">
                Dashboard Dompet
              </Text>
              <Text numberOfLines={1} className="text-[11px] font-semibold text-emerald-600">
                ● Aktif: {activeWallet.name}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={() => router.push('/(admin)/home')}
              activeOpacity={0.7}
              className="flex-row items-center bg-indigo-50 px-2.5 py-1.5 rounded-lg border border-indigo-200"
            >
              <Feather name="grid" size={13} color="#4f46e5" />
              <Text className="text-[11.5px] font-bold text-indigo-700 ml-1">Admin</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push('/(admin)/profile')}
              activeOpacity={0.7}
              accessibilityLabel="Profil Saya"
              className="w-8 h-8 rounded-lg bg-slate-100 items-center justify-center border border-slate-200"
            >
              <MaterialCommunityIcons name="account-circle" size={19} color="#1e293b" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleCancelOrBack}
              activeOpacity={0.7}
              className="flex-row items-center bg-red-50 px-2.5 py-1.5 rounded-lg border border-red-200"
            >
              <Feather name="log-out" size={13} color="#dc2626" />
              <Text className="text-[11.5px] font-bold text-red-600 ml-1">Keluar</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefreshDashboard} />
          }
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 20,
            paddingBottom: 32,
          }}
          showsVerticalScrollIndicator={false}
        >
          {/* Kartu Dompet Pilihan User (Style 27) */}
          <View
            style={{
              backgroundColor: activeWallet.design.bgPrimary,
              borderRadius: 22,
              padding: 24,
              marginBottom: 14,
              shadowColor: activeWallet.design.bgSecondary,
              shadowOffset: { width: 0, height: 12 },
              shadowOpacity: 0.35,
              shadowRadius: 18,
              elevation: 10,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                position: 'absolute',
                top: -40,
                left: -30,
                width: 170,
                height: 170,
                borderRadius: 85,
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
              }}
            />
            <View
              style={{
                position: 'absolute',
                bottom: -50,
                right: -20,
                width: 190,
                height: 190,
                borderRadius: 95,
                backgroundColor: 'rgba(0, 0, 0, 0.18)',
              }}
            />

            <View className="flex-row items-center justify-between mb-6">
              <View className="flex-row items-center">
                <View
                  style={{
                    width: 40,
                    height: 28,
                    borderRadius: 6,
                    backgroundColor: '#eab308',
                    paddingHorizontal: 5,
                    paddingVertical: 5,
                    justifyContent: 'space-between',
                  }}
                >
                  <View style={{ height: 1.5, backgroundColor: 'rgba(113, 63, 18, 0.35)', width: '100%' }} />
                  <View style={{ height: 1.5, backgroundColor: 'rgba(113, 63, 18, 0.35)', width: '75%' }} />
                  <View style={{ height: 1.5, backgroundColor: 'rgba(113, 63, 18, 0.35)', width: '100%' }} />
                </View>

                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    borderWidth: 1.2,
                    borderColor: 'rgba(255,255,255,0.65)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginLeft: 10,
                  }}
                >
                  <MaterialCommunityIcons name="contactless-payment" size={14} color="rgba(255,255,255,0.9)" />
                </View>
              </View>

              <View
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.45)',
                  paddingHorizontal: 12,
                  paddingVertical: 5,
                  borderRadius: 999,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#34d399', marginRight: 6 }} />
                <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '700', letterSpacing: 0.8 }}>
                  PAYNEX E-WALLET
                </Text>
              </View>
            </View>

            <View className="mb-6">
              <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '600', letterSpacing: 0.8 }}>
                SALDO TERSEDIA
              </Text>
              <Text style={{ color: activeWallet.accent.textColor, fontSize: 32, fontWeight: '800', marginTop: 2 }}>
                Rp {formatRupiah(activeWallet.balance)}
              </Text>
            </View>

            <View className="flex-row items-end justify-between">
              <View className="flex-1 mr-4">
                <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 9.5, fontWeight: '600', letterSpacing: 0.8 }}>
                  NAMA DOMPET
                </Text>
                <Text numberOfLines={1} style={{ color: activeWallet.accent.textColor, fontSize: 16, fontWeight: '700', marginTop: 2 }}>
                  {activeWallet.name}
                </Text>
              </View>

              <View className="items-end">
                <Text style={{ color: activeWallet.accent.textColor, fontSize: 11.5, fontWeight: '700', letterSpacing: 1.5 }}>
                  ••••  9021
                </Text>
                <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 9, fontWeight: '600', letterSpacing: 0.5, marginTop: 2 }}>
                  VALID THRU 12/29
                </Text>
              </View>
            </View>
          </View>

          {/* Info Ringkas Total Saldo Gabungan */}
          <View className="flex-row items-center justify-between bg-white rounded-2xl px-4 py-3 border border-slate-100 mb-5">
            <View>
              <Text className="text-[11px] font-semibold text-slate-500">
                Total Saldo Tergabung ({Math.max(1, savedDompets.length)} Dompet)
              </Text>
              <Text className="text-[15px] font-extrabold text-[#0f172a]">
                Rp {formatRupiah(totalCombinedSaldo)}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push('/(admin)/dompet')}
              className="bg-[#eef2ff] px-3 py-1.5 rounded-full border border-indigo-200"
            >
              <Text className="text-[11.5px] font-bold text-[#3828D0]">+ Tambah Dompet</Text>
            </TouchableOpacity>
          </View>

          {/* Quick Action Menus (Terhubung ke Form Transaksi, Dompet & Admin) */}
          <View className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 mb-5">
            <Text className="text-[13px] font-bold text-[#1e293b] mb-3">Menu Transaksi Cepat</Text>
            <View className="flex-row items-center justify-around">
              <TouchableOpacity
                onPress={() => router.push({ pathname: '/transaksi/form', params: { type: 'in' } })}
                className="items-center"
              >
                <View className="w-12 h-12 rounded-2xl bg-emerald-50 items-center justify-center mb-1.5 border border-emerald-100">
                  <Feather name="plus-circle" size={22} color="#15803d" />
                </View>
                <Text className="text-[11px] font-semibold text-slate-700">Cash In</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push({ pathname: '/transaksi/form', params: { type: 'out' } })}
                className="items-center"
              >
                <View className="w-12 h-12 rounded-2xl bg-rose-50 items-center justify-center mb-1.5 border border-rose-100">
                  <Feather name="arrow-up-right" size={22} color="#dc2626" />
                </View>
                <Text className="text-[11px] font-semibold text-slate-700">Cash Out</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/(admin)/dompet')}
                className="items-center"
              >
                <View className="w-12 h-12 rounded-2xl bg-indigo-50 items-center justify-center mb-1.5 border border-indigo-100">
                  <Ionicons name="wallet-outline" size={21} color="#4f46e5" />
                </View>
                <Text className="text-[11px] font-semibold text-slate-700">Dompet</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() =>
                  router.push({ pathname: '/transaksi/form', params: { type: 'out', channel: 'qris' } })
                }
                className="items-center"
              >
                <View className="w-12 h-12 rounded-2xl bg-blue-50 items-center justify-center mb-1.5 border border-blue-100">
                  <MaterialCommunityIcons name="qrcode-scan" size={20} color="#2563eb" />
                </View>
                <Text className="text-[11px] font-semibold text-slate-700">Bayar QRIS</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Transaksi Hari Ini (Sesuai materi React Native Latihan Pak Sata) */}
          <View className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-[14px] font-bold text-[#1e293b]">Transaksi Hari Ini</Text>
              <View className="flex-row items-center gap-3">
                <TouchableOpacity
                  onPress={() => router.push('/transaksi/form')}
                >
                  <Text className="text-[12px] font-bold text-[#3828D0]">+ Catat & Struk</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleRefreshDashboard}
                  className="w-7 h-7 rounded-full bg-indigo-50 items-center justify-center"
                >
                  <Feather name="refresh-cw" size={14} color="#3828D0" />
                </TouchableOpacity>
              </View>
            </View>

            <View className="gap-2.5">
              {todayTransactions.length === 0 ? (
                <View className="bg-slate-50 rounded-xl p-4 border border-slate-100 items-center">
                  <Text className="text-xs text-slate-600 text-center">
                    Belum ada transaksi hari ini. Tekan <Text className="font-bold">Cash In</Text> atau{' '}
                    <Text className="font-bold">Cash Out</Text> untuk mencatat transaksi beserta foto struk.
                  </Text>
                </View>
              ) : (
                todayTransactions.map((tx) => (
                  <TransactionList
                    key={String(tx.id)}
                    title={tx.note || tx.method || 'Transaksi'}
                    walletName={tx.dompet?.name || tx.wallet_name || activeWallet.name}
                    date={formatTanggalHarian(tx.transaction_at)}
                    amount={Number(tx.amount)}
                    type={tx.type === 'in' ? 'in' : 'out'}
                    status="Berhasil"
                    hasReceipt={Boolean(tx.receipt_name || tx.receipt_local_uri)}
                    onPress={() => void handleOpenTxDetail(tx)}
                  />
                ))
              )}
            </View>
          </View>
        </ScrollView>

        {/* Modal Detail Transaksi & Pratinjau Struk */}
        <Modal
          visible={Boolean(selectedTx)}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedTx(null)}
        >
          <Pressable
            onPress={() => setSelectedTx(null)}
            className="flex-1 bg-black/50 items-center justify-center p-6"
          >
            <Pressable
              onPress={() => {}}
              className="w-full max-w-[360px] bg-white rounded-[24px] p-5"
            >
              <View className="flex-row items-center justify-between mb-3">
                <Text className="text-[16px] font-bold text-[#111827]">Detail Transaksi</Text>
                <TouchableOpacity onPress={() => setSelectedTx(null)}>
                  <Feather name="x" size={20} color="#4B5563" />
                </TouchableOpacity>
              </View>

              {selectedTx && (
                <View className="gap-3">
                  <View className="bg-[#F5F6FA] rounded-2xl p-4 gap-1.5">
                    <Text className="text-[15px] font-bold text-[#111827]">
                      {selectedTx.note || selectedTx.method}
                    </Text>
                    <Text className="text-[12.5px] text-[#6B7280]">
                      {selectedTx.method} • {formatTanggalHarian(selectedTx.transaction_at)}
                    </Text>
                    <Text
                      className={`text-[20px] font-extrabold mt-1 ${
                        selectedTx.type === 'in' ? 'text-[#15803D]' : 'text-[#C81E1E]'
                      }`}
                    >
                      {selectedTx.type === 'in' ? '+' : '-'}Rp{' '}
                      {Number(selectedTx.amount).toLocaleString('id-ID')}
                    </Text>
                  </View>

                  {(receiptPreviewUrl || selectedTx.receipt_name) && (
                    <View className="bg-[#F2F4FB] rounded-2xl p-3 items-center border border-slate-200">
                      {receiptPreviewUrl ? (
                        <Image
                          source={{ uri: receiptPreviewUrl }}
                          style={{ width: '100%', height: 220, borderRadius: 12 }}
                          contentFit="contain"
                        />
                      ) : (
                        <MaterialCommunityIcons
                          name="receipt-text-check-outline"
                          size={40}
                          color="#3828D0"
                        />
                      )}
                      <Text numberOfLines={1} className="text-[12px] text-[#4B5563] mt-2">
                        {selectedTx.receipt_name || 'Lampiran Struk'}
                      </Text>
                    </View>
                  )}

                  <TouchableOpacity
                    onPress={() => setSelectedTx(null)}
                    className="bg-[#2518b8] rounded-full py-3 items-center"
                  >
                    <Text className="text-[14px] font-bold text-white">Tutup</Text>
                  </TouchableOpacity>
                </View>
              )}
            </Pressable>
          </Pressable>
        </Modal>
      </SafeAreaView>
    );
  }

  // ==========================================
  // VIEW: FORM INPUT / PEMILIHAN TEMA PERTAMA KALI
  // ==========================================
  return (
    <SafeAreaView className="flex-1 bg-white">
      <LoadingUI visible={loadingAction.visible} message={loadingAction.message} />

      {/* Top Header */}
      <View className="flex-row items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-white">
        <View className="flex-row items-center">
          <Text className="text-[17px] font-bold text-[#0f172a]">Atur Dompet & Tema</Text>
        </View>

        <View className="flex-row items-center gap-2">
          <TouchableOpacity
            onPress={() => router.push('/(admin)/profile')}
            className="w-8 h-8 rounded-lg bg-slate-100 items-center justify-center border border-slate-200"
          >
            <MaterialCommunityIcons name="account-circle" size={18} color="#1e293b" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleCancelOrBack}
            className="flex-row items-center bg-red-50 px-2.5 py-1.5 rounded-lg border border-red-200"
          >
            <Feather name="log-out" size={13} color="#dc2626" />
            <Text className="text-[11px] font-bold text-red-600 ml-1">Keluar</Text>
          </TouchableOpacity>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 20,
            paddingTop: 18,
            paddingBottom: 28,
          }}
          showsVerticalScrollIndicator={false}
        >
          {/* Notification Banner */}
          {notification && (
            <View
              className={`flex-row items-center justify-between px-4 py-3 rounded-xl mb-4 border ${
                notification.type === 'error'
                  ? 'bg-red-50 border-red-200'
                  : 'bg-emerald-50 border-emerald-200'
              }`}
            >
              <View className="flex-row items-center flex-1 mr-2">
                <FontAwesome
                  name={notification.type === 'error' ? 'exclamation-circle' : 'check-circle'}
                  size={16}
                  color={notification.type === 'error' ? '#dc2626' : '#16a34a'}
                />
                <Text
                  className={`ml-2 text-xs font-medium flex-1 ${
                    notification.type === 'error' ? 'text-red-600' : 'text-emerald-700'
                  }`}
                >
                  {notification.message}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setNotification(null)} className="p-1">
                <FontAwesome
                  name="close"
                  size={14}
                  color={notification.type === 'error' ? '#dc2626' : '#16a34a'}
                />
              </TouchableOpacity>
            </View>
          )}

          {/* E-Wallet Card Preview */}
          <View
            style={{
              backgroundColor: selectedDesign.bgPrimary,
              borderRadius: 20,
              padding: 22,
              marginBottom: 24,
              shadowColor: selectedDesign.bgSecondary,
              shadowOffset: { width: 0, height: 10 },
              shadowOpacity: 0.28,
              shadowRadius: 16,
              elevation: 8,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                position: 'absolute',
                top: -40,
                left: -30,
                width: 160,
                height: 160,
                borderRadius: 80,
                backgroundColor: 'rgba(255, 255, 255, 0.07)',
              }}
            />
            <View
              style={{
                position: 'absolute',
                bottom: -50,
                right: -20,
                width: 180,
                height: 180,
                borderRadius: 90,
                backgroundColor: 'rgba(0, 0, 0, 0.16)',
              }}
            />

            <View className="flex-row items-center justify-between mb-6">
              <View className="flex-row items-center">
                <View
                  style={{
                    width: 38,
                    height: 27,
                    borderRadius: 6,
                    backgroundColor: '#eab308',
                    paddingHorizontal: 5,
                    paddingVertical: 5,
                    justifyContent: 'space-between',
                  }}
                >
                  <View style={{ height: 1.5, backgroundColor: 'rgba(113, 63, 18, 0.35)', width: '100%' }} />
                  <View style={{ height: 1.5, backgroundColor: 'rgba(113, 63, 18, 0.35)', width: '75%' }} />
                  <View style={{ height: 1.5, backgroundColor: 'rgba(113, 63, 18, 0.35)', width: '100%' }} />
                </View>

                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    borderWidth: 1.2,
                    borderColor: 'rgba(255,255,255,0.65)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginLeft: 10,
                  }}
                >
                  <MaterialCommunityIcons name="contactless-payment" size={13} color="rgba(255,255,255,0.9)" />
                </View>
              </View>

              <View
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.42)',
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                  borderRadius: 999,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#34d399', marginRight: 6 }} />
                <Text style={{ color: '#ffffff', fontSize: 9.5, fontWeight: '700', letterSpacing: 0.7 }}>
                  PAYNEX E-WALLET
                </Text>
              </View>
            </View>

            <View className="mb-6">
              <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 10, fontWeight: '600', letterSpacing: 0.8 }}>
                SALDO TERSEDIA
              </Text>
              <Text style={{ color: selectedAccent.textColor, fontSize: 27, fontWeight: '800', marginTop: 2 }}>
                Rp {formatRupiah(balance)}
              </Text>
            </View>

            <View className="flex-row items-end justify-between">
              <View className="flex-1 mr-4">
                <Text style={{ color: 'rgba(255,255,255,0.68)', fontSize: 9, fontWeight: '600', letterSpacing: 0.8 }}>
                  NAMA DOMPET
                </Text>
                <Text numberOfLines={1} style={{ color: selectedAccent.textColor, fontSize: 15, fontWeight: '700', marginTop: 2 }}>
                  {walletName.trim() || 'Dompet Utama'}
                </Text>
              </View>

              <View className="items-end">
                <Text style={{ color: selectedAccent.textColor, fontSize: 11, fontWeight: '700', letterSpacing: 1.5 }}>
                  ••••  9021
                </Text>
                <Text style={{ color: 'rgba(255,255,255,0.68)', fontSize: 9, fontWeight: '600', letterSpacing: 0.5, marginTop: 2 }}>
                  VALID THRU 12/29
                </Text>
              </View>
            </View>
          </View>

          {/* Section 1: Nama Dompet */}
          <View className="mb-5">
            <View className="flex-row items-center justify-between mb-2">
              <Text className="text-[13.5px] font-bold text-[#1e293b]">Nama Dompet</Text>
              <Text className="text-[11px] text-[#64748b]">Wajib diisi</Text>
            </View>

            <View className="flex-row items-center bg-[#f8fafc] border border-[#f1f5f9] rounded-xl px-3.5 py-2.5 mb-2.5 overflow-hidden">
              <Ionicons name="wallet-outline" size={18} color="#475569" />
              <TextInput
                value={walletName}
                onChangeText={(text) => {
                  setWalletName(text);
                  if (notification) setNotification(null);
                }}
                placeholder="Dompet Utama"
                placeholderTextColor="#94a3b8"
                className="flex-1 ml-2.5 text-[14px] font-medium text-[#1e293b] py-0.5"
                style={[
                  { minWidth: 0 },
                  Platform.OS === 'web'
                    ? ({ width: 0, minWidth: 0, outlineStyle: 'none', outlineWidth: 0 } as unknown as TextStyle)
                    : null,
                ]}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {WALLET_PRESETS.map((preset) => {
                const isSelected =
                  walletName.toLowerCase() === preset.toLowerCase() ||
                  walletName.toLowerCase() === `dompet ${preset.toLowerCase()}`;
                return (
                  <TouchableOpacity
                    key={preset}
                    activeOpacity={0.75}
                    onPress={() => setWalletName(`Dompet ${preset}`)}
                    style={{
                      backgroundColor: isSelected ? '#e0e7ff' : '#eef2ff',
                      borderColor: isSelected ? '#6366f1' : 'transparent',
                      borderWidth: 1,
                      paddingHorizontal: 14,
                      paddingVertical: 7,
                      borderRadius: 999,
                    }}
                  >
                    <Text style={{ color: isSelected ? '#312e81' : '#334155', fontSize: 12, fontWeight: '600' }}>
                      {preset}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Section 2: Saldo Awal */}
          <View className="mb-5">
            <View className="flex-row items-center justify-between mb-2">
              <Text className="text-[13.5px] font-bold text-[#1e293b]">Saldo Awal</Text>
              <Text className="text-[11px] font-semibold text-[#15803d]">Bebas Biaya Admin</Text>
            </View>

            <View className="flex-row items-center bg-[#f8fafc] border border-[#f1f5f9] rounded-xl px-4 py-2.5 overflow-hidden">
              <Text className="text-[15px] font-bold text-[#1e293b] mr-2 shrink-0">Rp</Text>
              <TextInput
                value={formatRupiah(balance)}
                onChangeText={handleBalanceTextChange}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor="#94a3b8"
                className="flex-1 text-[22px] font-extrabold text-[#0f172a] py-0.5"
                style={[
                  { minWidth: 0 },
                  Platform.OS === 'web'
                    ? ({ width: 0, minWidth: 0, outlineStyle: 'none', outlineWidth: 0 } as unknown as TextStyle)
                    : null,
                ]}
              />
            </View>

            <Text className="text-[11px] text-[#64748b] mt-1.5 mb-2.5">
              Saldo saat dompet baru ini dibuat (default Rp 0).
            </Text>

            <View className="flex-row items-center" style={{ gap: 10 }}>
              {[
                { label: '100 Rb', value: 100000 },
                { label: '500 Rb', value: 500000 },
                { label: '1 Juta', value: 1000000 },
              ].map((item) => (
                <TouchableOpacity
                  key={item.label}
                  activeOpacity={0.75}
                  onPress={() => handleQuickAddBalance(item.value)}
                  className="bg-[#f8fafc] border border-[#f1f5f9] rounded-xl px-4 py-2.5 flex-row items-center justify-center"
                >
                  <Text className="text-[#3730a3] font-bold text-xs mr-1">+</Text>
                  <Text className="text-[#0f172a] font-bold text-xs">{item.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Section 3: Pilihan Desain Kartu */}
          <View className="mb-5">
            <View className="flex-row items-center justify-between mb-2.5">
              <Text className="text-[13.5px] font-bold text-[#1e293b]">Pilihan Desain Kartu</Text>
              <Text className="text-[11px] text-[#64748b]">{selectedDesign.name}</Text>
            </View>

            <View className="flex-row items-center justify-between">
              {CARD_DESIGNS.map((design) => {
                const isSelected = design.id === selectedDesignId;
                return (
                  <TouchableOpacity
                    key={design.id}
                    activeOpacity={0.8}
                    onPress={() => setSelectedDesignId(design.id)}
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 14,
                      backgroundColor: design.swatchColor,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: isSelected ? 2.5 : 0,
                      borderColor: '#4f46e5',
                    }}
                  >
                    {isSelected && <Feather name="check" size={18} color="#ffffff" />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Section 4: Warna Huruf & Aksen */}
          <View className="mb-6">
            <View className="flex-row items-center justify-between mb-2.5">
              <Text className="text-[13.5px] font-bold text-[#1e293b]">Warna Huruf & Aksen</Text>
              <Text className="text-[11px] text-[#64748b]">{selectedAccent.subtitle}</Text>
            </View>

            <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
              {ACCENT_OPTIONS.map((accent) => {
                const isSelected = accent.id === selectedAccentId;
                return (
                  <TouchableOpacity
                    key={accent.id}
                    activeOpacity={0.8}
                    onPress={() => setSelectedAccentId(accent.id)}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isSelected ? '#eef2ff' : '#f8fafc',
                      borderWidth: 1,
                      borderColor: isSelected ? '#c7d2fe' : '#f1f5f9',
                      paddingVertical: 9,
                      paddingHorizontal: 10,
                      borderRadius: 999,
                    }}
                  >
                    <View
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: 6,
                        backgroundColor: accent.dotColor,
                        borderWidth: accent.id === 'white' ? 1 : 0,
                        borderColor: '#cbd5e1',
                        marginRight: 6,
                      }}
                    />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a' }}>
                      {accent.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Bottom CTA Button */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleSaveWallet}
            style={{
              backgroundColor: '#2518b8',
              borderRadius: 999,
              paddingVertical: 15,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#2518b8',
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: 0.28,
              shadowRadius: 12,
              elevation: 5,
            }}
          >
            <MaterialCommunityIcons name="credit-card-plus-outline" size={18} color="#ffffff" />
            <Text className="text-white font-bold text-[14.5px] ml-2">Simpan & Buka Dashboard</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
