import { useEffect, useMemo, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  ApiClient,
  LocalSettingsGateway,
  ProjectDetailPresenter,
  ProjectsPresenter,
  SettingsPresenter,
  type Project,
} from '@splatia/core';
import { ProjectScreen } from './src/features/projects/ProjectScreen';
import { ProjectsScreen } from './src/features/projects/ProjectsScreen';
import { SettingsScreen } from './src/features/settings/SettingsScreen';
import { expoPhotoPicker } from './src/media/photoPicker';
import { toUploadableFile } from './src/media/uploadableFile';
import { SecureStoreStorage } from './src/storage/SecureStoreStorage';
import { Button, colors } from './src/ui/components';

// Composition root: the only place where concrete implementations are wired together.
const gateway = new LocalSettingsGateway(new SecureStoreStorage(SecureStore));
const settingsPresenter = new SettingsPresenter(gateway);

type Tab = 'projects' | 'settings';

/** Rebuilds the API client from the saved settings each time the user comes back to a tab. */
function useApiClient(tab: Tab): ApiClient | null {
  const [client, setClient] = useState<ApiClient | null>(null);
  useEffect(() => {
    let cancelled = false;
    void gateway.load().then((settings) => {
      if (!cancelled) {
        setClient(
          settings.apiToken === '' ? null : new ApiClient(settings, undefined, toUploadableFile),
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [tab]);
  return client;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('settings');
  const [project, setProject] = useState<Project | null>(null);
  const client = useApiClient(tab);

  const projectsPresenter = useMemo(() => (client ? new ProjectsPresenter(client) : null), [client]);
  const detailPresenter = useMemo(
    () => (client && project ? new ProjectDetailPresenter(client, project.id) : null),
    [client, project],
  );

  function renderProjects() {
    if (!projectsPresenter) {
      return (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Enter the server address and the access token in Settings first.
          </Text>
        </View>
      );
    }
    if (project && detailPresenter) {
      return (
        <ProjectScreen
          projectName={project.name}
          presenter={detailPresenter}
          picker={expoPhotoPicker}
          onBack={() => setProject(null)}
        />
      );
    }
    return <ProjectsScreen presenter={projectsPresenter} onOpen={setProject} />;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root}>
        <View style={styles.content}>
          {tab === 'settings' ? <SettingsScreen presenter={settingsPresenter} /> : renderProjects()}
        </View>
        <View style={styles.tabs}>
          <View style={styles.tab}>
            <Button label="Projects" onPress={() => setTab('projects')} secondary={tab !== 'projects'} />
          </View>
          <View style={styles.tab}>
            <Button label="Settings" onPress={() => setTab('settings')} secondary={tab !== 'settings'} />
          </View>
        </View>
        <StatusBar style="auto" />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  tab: { flex: 1 },
  notice: { flex: 1, padding: 24, justifyContent: 'center' },
  noticeText: { color: colors.text, fontSize: 16 },
});
