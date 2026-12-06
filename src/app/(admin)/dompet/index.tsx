import { CardColorPicker, CardDompet, Chip, LoadingUi, MyButton, MyTextInput } from '@/components';
import { CARD_ACCENTS, DEFAULT_CARD_ACCENT, DEFAULT_CARD_THEME } from '@/constants/cardThemes';
import { notifyAlert } from '@/lib/alert';
import { insertDompet } from '@/lib/supabase';
import { useAppSelector } from '@/store/hooks';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

export default function AdminDompetScreen() {
    const { user, localUser } = useAppSelector((state) => state.auth);
    const activeUserId = user?.id || localUser?.id || 'guest-user';
    const [namaDompet, setNamaDompet] = useState('');
    const [saldoAwal, setSaldoAwal] = useState('');
    const [theme, setTheme] = useState(DEFAULT_CARD_THEME);
    const [accent, setAccent] = useState(DEFAULT_CARD_ACCENT);
    const [loading, setLoading] = useState(false);

    const router = useRouter();

    const onChangeSaldo = (text: string) => {
        setSaldoAwal(text.replace(/[^0-9]/g, ''));
    };

    const onSimpanDompet = async () => {
        try {
            setLoading(true);
            if (namaDompet.trim().length < 1) {
                throw new Error('Nama dompet wajib diisi');
            }

            const { error } = await insertDompet({
                userId: activeUserId,
                user_id: activeUserId,
                name: namaDompet.trim(),
                cardBackground: theme.color,
                cardbackground: theme.id,
                cardColor: accent.color,
                cardcolor: accent.color,
                balance: Number(saldoAwal) || 0,
            });

            if (error) throw error;

            notifyAlert('Sukses', 'Dompet berhasil disimpan', [
                {
                    text: 'OK',
                    onPress: () => {
                        if (router.canGoBack()) {
                            router.back();
                        } else {
                            router.replace('/(admin)/home');
                        }
                    },
                },
            ]);
        } catch (error: any) {
            console.error('Error saat menyimpan dompet:', error);
            notifyAlert('Error', error.message || 'Terjadi kesalahan saat menyimpan dompet');
        } finally {
            setLoading(false);
        }
    };

    const onBatal = () => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/');
        }
    };

    return (
        <ScrollView className="flex-1 bg-white" contentContainerClassName="p-4 bg-white pb-10">
            <CardDompet
                saldo={Number(saldoAwal) || 0}
                namaDompet={namaDompet.trim() || 'Dompet Utama'}
                nomorKartu="9021"
                validThru="12/29"
                theme={theme}
                accentColor={accent.color}
            />
            <LoadingUi visible={loading} />

            <View className="mt-6">
                <Text className="text-[14px] font-semibold text-[#0A0A0A] mb-2">Nama Dompet</Text>
                <MyTextInput
                    value={namaDompet}
                    onChangeText={setNamaDompet}
                    placeholder="Contoh: Dompet Utama"
                />

                <Text className="text-[14px] font-semibold text-[#0A0A0A] mb-2">Saldo Awal</Text>
                <MyTextInput
                    value={saldoAwal}
                    onChangeText={onChangeSaldo}
                    placeholder="0"
                    keyboardType="numeric"
                />

                <CardColorPicker value={theme.id} onChange={setTheme} />

                <View className="mb-[15px]">
                    <View className="flex-row justify-between items-center mb-[10px]">
                        <Text className="text-[14px] font-semibold text-[#0A0A0A]">Warna Huruf & Aksen</Text>
                        <Text className="text-[13px] text-[#626262]">{accent.fullName}</Text>
                    </View>
                    <View className="flex-row gap-2">
                        {CARD_ACCENTS.map((item) => (
                            <Chip
                                key={item.id}
                                label={item.name}
                                dotColor={item.color}
                                selected={item.id === accent.id}
                                onPress={() => setAccent(item)}
                                className="flex-1"
                            />
                        ))}
                    </View>
                </View>
            </View>

            <View className="flex-col gap-2 mt-4">
                <MyButton text="Simpan Dompet" btnType="Primary" action={onSimpanDompet} />
                <MyButton text="Batal" btnType="Secondary" action={onBatal} />
            </View>
        </ScrollView>
    );
}
