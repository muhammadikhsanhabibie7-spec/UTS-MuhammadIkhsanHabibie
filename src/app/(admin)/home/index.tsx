import { ActionButton, CardDompet, LoadingUi, MyButton, TransactionList } from '@/components';
import { DEFAULT_CARD_ACCENT, DEFAULT_CARD_THEME } from '@/constants/cardThemes';
import { getReceiptSignedUrl } from '@/lib/receiptStorage';
import { DompetItem, getDompetList, getTodayTransaksi, TransactionItem } from '@/lib/supabase';
import { useAppSelector } from '@/store/hooks';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Pressable,
    RefreshControl,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

function formatTanggalHarian(isoStr: string): string {
    const d = new Date(isoStr);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `Hari ini, ${hh}:${mm}`;
}

export default function AdminHomeScreen() {
    const { user, localUser } = useAppSelector((state) => state.auth);
    const activeUserId = user?.id || localUser?.id || '';
    const [loading, setLoading] = useState(false);
    const router = useRouter();
    const [dataDompet, setDataDompet] = useState<DompetItem[]>([]);
    const [dataTransaksi, setDataTransaksi] = useState<TransactionItem[]>([]);
    const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
    const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);

    const onLoadData = useCallback(async () => {
        try {
            setLoading(true);
            const [{ data: dompetList }, { data: transaksiList }] = await Promise.all([
                getDompetList(activeUserId || undefined),
                getTodayTransaksi(activeUserId || undefined),
            ]);
            setDataDompet(dompetList ?? []);
            setDataTransaksi(transaksiList ?? []);
        } catch (error) {
            console.log('Error saat load data:', error);
        } finally {
            setLoading(false);
        }
    }, [activeUserId]);

    useFocusEffect(
        useCallback(() => {
            void onLoadData();
        }, [onLoadData])
    );

    const totalSaldo = useMemo(
        () => dataDompet.reduce((acc, d) => acc + (Number(d.balance) || 0), 0),
        [dataDompet]
    );

    const handleOpenTxDetail = async (tx: TransactionItem) => {
        setSelectedTx(tx);
        setReceiptPreviewUrl(tx.receipt_local_uri ?? null);
        if (!tx.receipt_local_uri && tx.receipt_name) {
            const signed = await getReceiptSignedUrl(tx.receipt_name);
            if (signed) {
                setReceiptPreviewUrl(signed);
            }
        }
    };

    return (
        <ScrollView
            className="flex-1 bg-white"
            refreshControl={<RefreshControl refreshing={loading} onRefresh={onLoadData} />}
        >
            <View className="p-4 bg-white">
                <LoadingUi visible={loading && dataDompet.length === 0} />

                <CardDompet
                    saldo={totalSaldo}
                    namaDompet="TOTAL SALDO TERGABUNG"
                    nomorKartu="T001"
                    theme={DEFAULT_CARD_THEME}
                    accentColor={DEFAULT_CARD_ACCENT.color}
                />

                <View className="flex-row gap-3 py-5">
                    <ActionButton
                        type="cash-in"
                        onPress={() => router.push({ pathname: '/transaksi/form', params: { type: 'in' } })}
                    />
                    <ActionButton
                        type="cash-out"
                        onPress={() => router.push({ pathname: '/transaksi/form', params: { type: 'out' } })}
                    />
                </View>

                <View className="flex gap-2 flex-row justify-between pb-4">
                    <MyButton
                        text="Tambah Dompet"
                        btnType="Primary"
                        action={() => router.push('/(admin)/dompet')}
                    />
                    <MyButton
                        text="Dashboard Style 27"
                        btnType="Secondary"
                        action={() => router.replace('/')}
                    />
                </View>

                <View className="flex gap-2 flex-row justify-between py-4 items-center">
                    <View>
                        <Text className="text-[18px] font-bold text-[#131B2E]">Transaksi Hari Ini</Text>
                    </View>
                    <View className="flex-row items-center gap-3">
                        <TouchableOpacity
                            onPress={() => router.push('/transaksi/form')}
                        >
                            <Text className="text-[#3525CD] font-semibold">+ Catat</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={onLoadData}
                            disabled={loading}
                            className="w-8 h-8 items-center justify-center rounded-full bg-[#ECEEF8]"
                            accessibilityLabel="Muat ulang transaksi hari ini"
                        >
                            {loading ? (
                                <ActivityIndicator size="small" color="#3525CD" />
                            ) : (
                                <Feather name="refresh-cw" size={16} color="#3525CD" />
                            )}
                        </TouchableOpacity>
                    </View>
                </View>

                <View className="gap-3 pb-8">
                    {dataTransaksi.length === 0 ? (
                        <View className="items-center py-8 bg-[#F8FAFC] rounded-2xl border border-slate-100">
                            <Text className="text-[13px] text-[#6B7280]">
                                Belum ada transaksi hari ini. Tekan Cash-In atau Cash-Out untuk memulai.
                            </Text>
                        </View>
                    ) : (
                        dataTransaksi.map((item) => (
                            <TransactionList
                                key={String(item.id)}
                                title={item.note || item.method || 'Transaksi'}
                                walletName={item.dompet?.name || item.wallet_name}
                                date={formatTanggalHarian(item.transaction_at)}
                                amount={Number(item.amount)}
                                type={item.type === 'in' ? 'in' : 'out'}
                                status="Berhasil"
                                hasReceipt={Boolean(item.receipt_name || item.receipt_local_uri)}
                                onPress={() => void handleOpenTxDetail(item)}
                            />
                        ))
                    )}
                </View>
            </View>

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
                                <View className="bg-[#F5F6FA] rounded-2xl p-4 gap-2">
                                    <Text className="text-[15px] font-bold text-[#111827]">
                                        {selectedTx.note || selectedTx.method}
                                    </Text>
                                    <Text className="text-[13px] text-[#6B7280]">
                                        {selectedTx.method} • {formatTanggalHarian(selectedTx.transaction_at)}
                                    </Text>
                                    <Text
                                        className={`text-[20px] font-extrabold ${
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
                                    className="bg-[#1F41BB] rounded-full py-3 items-center"
                                >
                                    <Text className="text-[14px] font-bold text-white">Tutup</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </Pressable>
                </Pressable>
            </Modal>
        </ScrollView>
    );
}
