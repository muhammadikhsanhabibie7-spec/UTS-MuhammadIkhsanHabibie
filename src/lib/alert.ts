import { Alert, type AlertButton, Platform } from 'react-native';

/**
 * Cross-platform alert helper: behaves identically to Alert.alert on iOS/Android
 * and falls back cleanly to browser alert/confirm on React Native Web.
 */
export function notifyAlert(title: string, message: string, buttons?: AlertButton[]) {
    if (Platform.OS === 'web') {
        const confirmBtn = buttons?.find((b) => b.style !== 'cancel' && b.onPress);
        const cancelBtn = buttons?.find((b) => b.style === 'cancel');
        if (
            cancelBtn &&
            confirmBtn &&
            typeof window !== 'undefined' &&
            typeof window.confirm === 'function'
        ) {
            if (window.confirm(`${title}\n\n${message}`)) {
                confirmBtn.onPress?.();
            } else {
                cancelBtn.onPress?.();
            }
            return;
        }
        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
            window.alert(`${title}\n\n${message}`);
        }
        confirmBtn?.onPress?.();
        return;
    }

    Alert.alert(title, message, buttons);
}
