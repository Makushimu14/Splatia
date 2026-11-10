import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaView } from 'react-native';
import { LocalSettingsGateway, SettingsPresenter } from '@splatia/core';
import { SettingsScreen } from './src/features/settings/SettingsScreen';
import { SecureStoreStorage } from './src/storage/SecureStoreStorage';

// Composition root: the only place where concrete implementations are wired together.
const gateway = new LocalSettingsGateway(new SecureStoreStorage(SecureStore));
const settingsPresenter = new SettingsPresenter(gateway);

export default function App() {
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <SettingsScreen presenter={settingsPresenter} />
      <StatusBar style="auto" />
    </SafeAreaView>
  );
}
