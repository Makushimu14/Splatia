import { useEffect } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { SettingsPresenter, SettingsStatus } from '@splatia/core';
import { usePresenterState } from './usePresenterState';

const STATUS_COLORS: Record<SettingsStatus, string> = {
  idle: '#666',
  testing: '#666',
  success: '#1e8e4e',
  error: '#c62828',
};

interface Props {
  presenter: SettingsPresenter;
}

export function SettingsScreen({ presenter }: Props) {
  const state = usePresenterState(presenter);

  useEffect(() => {
    void presenter.init();
  }, [presenter]);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <Text style={styles.title}>Server settings</Text>

      <Text style={styles.label}>Server address</Text>
      <TextInput
        style={styles.input}
        value={state.serverUrl}
        onChangeText={(text) => presenter.setServerUrl(text)}
        placeholder="http://192.168.1.20:8000"
        placeholderTextColor="#888888"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="done"
        onSubmitEditing={Keyboard.dismiss}
        accessibilityLabel="Server address"
      />

      <Text style={styles.label}>Access token</Text>
      <TextInput
        style={styles.input}
        value={state.apiToken}
        onChangeText={(text) => presenter.setApiToken(text)}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={Keyboard.dismiss}
        accessibilityLabel="Access token"
      />

      <View style={styles.actions}>
        <Pressable
          style={[styles.button, state.status === 'testing' && styles.disabled]}
          disabled={state.status === 'testing'}
          onPress={() => void presenter.testConnection()}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Test connection</Text>
        </Pressable>
        <Pressable
          style={styles.button}
          onPress={() => void presenter.save()}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Save</Text>
        </Pressable>
      </View>

      <Text style={[styles.status, { color: STATUS_COLORS[state.status] }]} accessibilityRole="alert">
        {state.message}
      </Text>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Colors are explicit so the screen stays readable whatever the phone's light/dark mode.
const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#ffffff' },
  container: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
  },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 12, color: '#111111' },
  label: { fontSize: 14, marginTop: 8, color: '#111111' },
  input: {
    borderWidth: 1,
    borderColor: '#bbbbbb',
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    color: '#111111',
    backgroundColor: '#ffffff',
  },
  actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  button: { backgroundColor: '#4f7cff', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  disabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontWeight: '600' },
  status: { marginTop: 12, minHeight: 20 },
});
