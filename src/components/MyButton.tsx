import { StyleSheet, Text, TouchableOpacity } from 'react-native';

type ButtonType = 'Primary' | 'Secondary';

interface MyButtonInterface {
    btnType: ButtonType;
    text: string;
    action: () => void;
}

export default function MyButton({ btnType, text, action }: MyButtonInterface) {
    const buttonStyle = () => (btnType === 'Primary' ? styles.buttonPrimary : styles.buttonSecondary);
    const buttonTextStyle = () =>
        btnType === 'Primary' ? styles.buttonTextPrimary : styles.buttonTextSecondary;

    return (
        <TouchableOpacity style={[styles.button, buttonStyle()]} onPress={action}>
            <Text style={[styles.buttonText, buttonTextStyle()]}>{text}</Text>
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    button: {
        height: 54,
        borderRadius: 12,
        display: 'flex',
        justifyContent: 'center',
        flex: 1,
    },
    buttonText: {
        textAlign: 'center',
        fontSize: 17,
        fontWeight: '600',
    },
    buttonPrimary: {
        backgroundColor: '#1F41BB',
    },
    buttonTextPrimary: {
        color: '#FFFFFF',
    },
    buttonSecondary: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    buttonTextSecondary: {
        color: '#0A0A0A',
    },
});
