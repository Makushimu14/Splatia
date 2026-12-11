import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Palette } from '@splatia/core';
import { useStyles } from './theme';

/** Corner radius and spacing shared by every screen. */
export const RADIUS = 14;
export const GAP = 12;

interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Outlined, for less important actions. */
  secondary?: boolean;
  /** Takes the free width in a row. */
  grow?: boolean;
}

export function Button({ label, onPress, disabled, secondary, grow }: ButtonProps): ReactNode {
  const styles = useStyles(buttonStyles);
  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        grow && styles.grow,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
    >
      <Text style={[styles.label, secondary && styles.secondaryLabel]}>{label}</Text>
    </Pressable>
  );
}

const buttonStyles = (p: Palette) =>
  StyleSheet.create({
    button: {
      backgroundColor: p.primary,
      paddingVertical: 12,
      paddingHorizontal: 18,
      borderRadius: 12,
      alignItems: 'center',
      // Side by side, buttons share the tallest one's height (e.g. a label on two lines):
      // the shorter label stays in the middle.
      justifyContent: 'center',
    },
    secondary: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: p.primaryText },
    grow: { flex: 1 },
    pressed: { opacity: 0.75 },
    disabled: { opacity: 0.45 },
    label: { color: p.onPrimary, fontWeight: '600', fontSize: 15, textAlign: 'center' },
    secondaryLabel: { color: p.primaryText },
  });

/** A rounded block grouping one part of a screen, with an optional title. */
export function Card({
  title,
  children,
  style,
}: {
  title?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}): ReactNode {
  const styles = useStyles(cardStyles);
  return (
    <View style={[styles.card, style]}>
      {title !== undefined && (
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      )}
      {children}
    </View>
  );
}

const cardStyles = (p: Palette) =>
  StyleSheet.create({
    card: {
      backgroundColor: p.surface,
      borderRadius: RADIUS,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 16,
      gap: GAP,
    },
    title: { fontSize: 17, fontWeight: '700', color: p.text },
  });

/** A row of choices, one of them selected (e.g. the theme). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}): ReactNode {
  const styles = useStyles(segmentedStyles);
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            style={[styles.option, selected && styles.selected]}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
          >
            <Text style={[styles.text, selected && styles.selectedText]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const segmentedStyles = (p: Palette) =>
  StyleSheet.create({
    row: { flexDirection: 'row', backgroundColor: p.surfaceAlt, borderRadius: 12, padding: 4 },
    option: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
    selected: { backgroundColor: p.primary },
    text: { color: p.text, fontWeight: '500' },
    selectedText: { color: p.onPrimary, fontWeight: '700' },
  });

/** A thin bar filled to `value` (0 to 1). */
export function ProgressBar({ value }: { value: number }): ReactNode {
  const styles = useStyles(progressStyles);
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: percent }}
    >
      <View style={[styles.fill, { width: `${percent}%` }]} />
    </View>
  );
}

const progressStyles = (p: Palette) =>
  StyleSheet.create({
    track: { height: 8, borderRadius: 4, backgroundColor: p.surfaceAlt, overflow: 'hidden' },
    fill: { height: 8, borderRadius: 4, backgroundColor: p.accent },
  });
