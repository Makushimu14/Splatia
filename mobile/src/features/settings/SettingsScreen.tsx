import { useEffect } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  THEME_CHOICES,
  type Palette,
  type SettingsPresenter,
  type SettingsStatus,
  type ThemePresenter,
} from '@splatia/core';
import { mobileText } from '../../i18n/mobileText';
import { Button, Card, Segmented } from '../../ui/components';
import { useStyles, useTheme } from '../../ui/theme';
import { usePresenter } from '../usePresenter';

interface Props {
  presenter: SettingsPresenter;
  theme: ThemePresenter;
}

export function statusColor(palette: Palette, status: SettingsStatus): string {
  if (status === 'success') return palette.success;
  if (status === 'error') return palette.error;
  return palette.muted;
}

export function SettingsScreen({ presenter, theme }: Props) {
  const state = usePresenter(presenter);
  const themeState = usePresenter(theme);
  const { palette } = useTheme();
  const styles = useStyles(makeStyles);
  const text = mobileText();

  useEffect(() => {
    void presenter.init();
  }, [presenter]);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <Text style={styles.title} accessibilityRole="header">
          {text.settingsTab}
        </Text>

        <Card title={text.serverSettings}>
          <View style={styles.field}>
            <Text style={styles.label}>{text.serverAddress}</Text>
            <TextInput
              style={styles.input}
              value={state.serverUrl}
              onChangeText={(value) => presenter.setServerUrl(value)}
              placeholder="http://192.168.1.20:8000"
              placeholderTextColor={palette.muted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="done"
              onSubmitEditing={Keyboard.dismiss}
              accessibilityLabel={text.serverAddress}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{text.accessToken}</Text>
            <TextInput
              style={styles.input}
              value={state.apiToken}
              onChangeText={(value) => presenter.setApiToken(value)}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={Keyboard.dismiss}
              accessibilityLabel={text.accessToken}
            />
          </View>

          <View style={styles.actions}>
            <Button
              label={text.testConnection}
              onPress={() => void presenter.testConnection()}
              disabled={state.status === 'testing'}
              secondary
              grow
            />
            <Button label={text.save} onPress={() => void presenter.save()} grow />
          </View>

          {state.message !== '' && (
            <Text
              style={[styles.status, { color: statusColor(palette, state.status) }]}
              accessibilityRole="alert"
            >
              {state.message}
            </Text>
          )}
        </Card>

        <Card title={text.appearance}>
          <Segmented
            label={text.appearance}
            options={THEME_CHOICES.map((value) => ({ value, label: text.themeChoice[value] }))}
            value={themeState.choice}
            onChange={(choice) => void theme.choose(choice)}
          />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (p: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: p.background },
    container: { flexGrow: 1, padding: 20, gap: 16, backgroundColor: p.background },
    title: { fontSize: 30, fontWeight: '800', color: p.text, marginTop: 8 },
    field: { gap: 6 },
    label: { fontSize: 14, fontWeight: '600', color: p.muted },
    input: {
      borderWidth: 1,
      borderColor: p.border,
      borderRadius: 12,
      paddingVertical: 11,
      paddingHorizontal: 12,
      fontSize: 16,
      color: p.text,
      backgroundColor: p.surfaceAlt,
    },
    actions: { flexDirection: 'row', gap: 8 },
    status: { fontSize: 14 },
  });
