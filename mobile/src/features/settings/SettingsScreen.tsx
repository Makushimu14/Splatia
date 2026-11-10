import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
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
    <View style={styles.container}>
      <Text style={styles.title}>Server settings</Text>

      <Text style={styles.label}>Server address</Text>
      <TextInput
        style={styles.input}
        value={state.serverUrl}
        onChangeText={(text) => presenter.setServerUrl(text)}
        placeholder="http://192.168.1.20:8000"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 12 },
  label: { fontSize: 14, marginTop: 8 },
  input: { borderWidth: 1, borderColor: '#bbb', borderRadius: 8, padding: 10, fontSize: 16 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  button: { backgroundColor: '#4f7cff', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  disabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontWeight: '600' },
  status: { marginTop: 12, minHeight: 20 },
});
