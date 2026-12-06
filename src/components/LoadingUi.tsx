import { ActivityIndicator, Modal, View } from 'react-native';

export default function LoadingUi({ visible = false }: { visible?: boolean }) {
    if (!visible) return null;
    return (
        <Modal transparent animationType="fade" visible={visible}>
            <View className="flex-1 bg-black/45 justify-center items-center">
                <View className="bg-white rounded-2xl p-6 items-center justify-center shadow-lg">
                    <ActivityIndicator size="large" color="#1F41BB" />
                </View>
            </View>
        </Modal>
    );
}
