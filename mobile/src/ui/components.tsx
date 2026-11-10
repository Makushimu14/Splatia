import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

// Explicit colors keep every screen readable whatever the phone's light/dark mode.
export const colors = {
  background: '#ffffff',
  text: '#111111',
  muted: '#666666',
  border: '#bbbbbb',
  primary: '#4f7cff',
  success: '#1e8e4e',
  error: '#c62828',
} as const;

interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}

export function Button({ label, onPress, disabled, secondary }: ButtonProps): ReactNode {
  return (
    <Pressable
      style={[styles.button, secondary && styles.secondary, disabled && styles.disabled]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  secondary: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.primary },
  disabled: { opacity: 0.5 },
  buttonText: { color: '#ffffff', fontWeight: '600' },
  secondaryText: { color: colors.primary },
});
