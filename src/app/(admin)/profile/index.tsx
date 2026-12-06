import { notifyAlert } from '@/lib/alert';
import { clearLocalSessionUser, supabase } from '@/lib/supabase';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { clearAuth } from '@/store/slices/authSlice';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface MenuItemProps {
    icon: keyof typeof Feather.glyphMap;
    title: string;
    onPress?: () => void;
    isDestructive?: boolean;
}

function ProfileMenuItem({ icon, title, onPress, isDestructive }: MenuItemProps) {
    return (
        <TouchableOpacity style={styles.menuItem} activeOpacity={0.7} onPress={onPress}>
            <View style={styles.menuLeft}>
                <View
                    style={[
                        styles.menuIconContainer,
                        isDestructive && styles.menuIconContainerDestructive,
                    ]}
                >
                    <Feather name={icon} size={20} color={isDestructive ? '#EF4444' : '#1F41BB'} />
                </View>
                <Text style={[styles.menuText, isDestructive && styles.menuTextDestructive]}>
                    {title}
                </Text>
            </View>
            <Feather name="chevron-right" size={20} color={isDestructive ? '#FCA5A5' : '#94A3B8'} />
        </TouchableOpacity>
    );
}

export default function AdminProfileScreen() {
    const router = useRouter();
    const dispatch = useAppDispatch();
    const insets = useSafeAreaInsets();
    const { user, localUser } = useAppSelector((state) => state.auth);

    const displayName =
        (user?.user_metadata?.full_name as string | undefined) || localUser?.name || 'Pengguna PayNex';
    const email = user?.email || localUser?.email || '-';

    const handleSignOut = () => {
        notifyAlert('Sign Out', 'Apakah Anda yakin ingin keluar?', [
            { text: 'Batal', style: 'cancel' },
            {
                text: 'Keluar',
                style: 'destructive',
                onPress: async () => {
                    await clearLocalSessionUser().catch(() => {});
                    await supabase.auth.signOut().catch(() => {});
                    dispatch(clearAuth());
                    router.replace('/(auth)/sign-in');
                },
            },
        ]);
    };

    return (
        <View style={styles.screen}>
            <StatusBar barStyle="light-content" backgroundColor="#1F41BB" />

            <View style={[styles.headerArea, { paddingTop: Math.max(insets.top, 16) }]}>
                <View style={styles.navBar}>
                    <TouchableOpacity
                        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                        style={styles.navButton}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    >
                        <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
                    </TouchableOpacity>
                </View>

                <View style={styles.profileCard}>
                    <View style={styles.profileInfo}>
                        <Text style={styles.labelSub}>{displayName}</Text>
                        <Text style={styles.userEmail} numberOfLines={2}>
                            {email}
                        </Text>
                    </View>

                    <View style={styles.userIconWrapper}>
                        <MaterialCommunityIcons name="account" size={44} color="#1F41BB" />
                    </View>
                </View>
            </View>

            <View style={styles.bottomSheetContainer}>
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={[
                        styles.bottomSheetContent,
                        { paddingBottom: Math.max(insets.bottom + 20, 36) },
                    ]}
                >
                    <ProfileMenuItem
                        icon="credit-card"
                        title="Dashboard Dompet (Style 27)"
                        onPress={() => router.replace('/')}
                    />
                    <ProfileMenuItem
                        icon="layers"
                        title="Ringkasan Admin Home"
                        onPress={() => router.push('/(admin)/home')}
                    />
                    <ProfileMenuItem
                        icon="info"
                        title="About Us"
                        onPress={() =>
                            notifyAlert(
                                'Tentang PayNex E-Wallet',
                                'Aplikasi manajemen dompet & pencatatan transaksi (React Native + Expo + Redux + Supabase) oleh Muhammad Ikhsan Habibie.'
                            )
                        }
                    />
                    <ProfileMenuItem
                        icon="file-text"
                        title="Syarat dan Ketentuan"
                        onPress={() =>
                            notifyAlert(
                                'Syarat & Ketentuan',
                                'Data dompet dan transaksi tersimpan secara aman untuk keperluan pencatatan keuangan pribadi.'
                            )
                        }
                    />
                    <ProfileMenuItem
                        icon="shield"
                        title="Kebijakan Privasi"
                        onPress={() =>
                            notifyAlert(
                                'Kebijakan Privasi',
                                'Foto struk dan data transaksi hanya dapat diakses oleh akun Anda sendiri.'
                            )
                        }
                    />
                    <ProfileMenuItem
                        icon="log-out"
                        title="Sign Out"
                        isDestructive
                        onPress={handleSignOut}
                    />
                </ScrollView>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: '#1F41BB',
    },
    headerArea: {
        backgroundColor: '#1F41BB',
        paddingHorizontal: 20,
    },
    navBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
    },
    navButton: {
        padding: 4,
    },
    profileCard: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 20,
        marginTop: 14,
        marginBottom: 26,
        alignItems: 'center',
        justifyContent: 'space-between',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 14,
        elevation: 8,
    },
    profileInfo: {
        flex: 1,
        paddingRight: 16,
    },
    labelSub: {
        fontSize: 12,
        color: '#64748B',
        fontWeight: '600',
        marginBottom: 4,
    },
    userEmail: {
        fontSize: 16,
        fontWeight: '700',
        color: '#0F172A',
    },
    userIconWrapper: {
        width: 72,
        height: 72,
        borderRadius: 20,
        backgroundColor: '#EEF2FF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    bottomSheetContainer: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 36,
        borderTopRightRadius: 36,
        paddingHorizontal: 24,
        paddingTop: 28,
    },
    bottomSheetContent: {
        gap: 16,
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 10,
    },
    menuLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    menuIconContainer: {
        width: 46,
        height: 46,
        borderRadius: 14,
        backgroundColor: '#EEF2FF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    menuIconContainerDestructive: {
        backgroundColor: '#FEE2E2',
    },
    menuText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#1E293B',
    },
    menuTextDestructive: {
        color: '#EF4444',
    },
});
