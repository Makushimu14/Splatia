import { useEffect, useMemo, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as Localization from 'expo-localization';
import * as SecureStore from 'expo-secure-store';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  ApiClient,
  LocalSettingsGateway,
  ProjectPresenter,
  ProjectsPresenter,
  pickLocale,
  setLocale,
  SettingsPresenter,
  SyncService,
  type LocalProject,
} from '@splatia/core';
import { mobileText } from './src/i18n/mobileText';
import { ProjectScreen, type RemotePhotoSource } from './src/features/projects/ProjectScreen';
import { ProjectsScreen } from './src/features/projects/ProjectsScreen';
import { SettingsScreen } from './src/features/settings/SettingsScreen';
import { expoPhotoPicker } from './src/media/photoPicker';
import { toUploadableFile } from './src/media/uploadableFile';
import { ExpoPhotoFileStore } from './src/storage/ExpoPhotoFileStore';
import { openLocalDatabase } from './src/storage/openLocalDatabase';
import { SecureStoreStorage } from './src/storage/SecureStoreStorage';
import { SqliteLocalStore } from './src/storage/SqliteLocalStore';
import { Button, colors } from './src/ui/components';

// Composition root: the only place where concrete implementations are wired together.
// The phone's language, in the user's order of preference (French or English).
setLocale(pickLocale(Localization.getLocales().map((locale) => locale.languageTag)));
const gateway = new LocalSettingsGateway(new SecureStoreStorage(SecureStore));
const settingsPresenter = new SettingsPresenter(gateway);
const photoFiles = new ExpoPhotoFileStore();

/** The server client follows the saved settings; null while they are incomplete. */
let apiClient: ApiClient | null = null;
async function reloadApiClient(): Promise<void> {
  const settings = await gateway.load();
  apiClient = settings.apiToken === '' ? null : new ApiClient(settings, undefined, toUploadableFile);
}
const currentApi = () => apiClient;
const remotePhoto: RemotePhotoSource = (projectId, photoId) =>
  apiClient === null
    ? null
    : {
        thumbnail: apiClient.photoThumbnailSource(projectId, photoId),
        full: apiClient.photoSource(projectId, photoId),
      };

interface LocalData {
  store: SqliteLocalStore;
  sync: SyncService;
  projects: ProjectsPresenter;
}

/** Opens the phone's database once; the app works offline from then on. */
function useLocalData(): { data: LocalData | null; error: string } {
  const [data, setData] = useState<LocalData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    openLocalDatabase()
      .then((db) => {
        const store = new SqliteLocalStore(db);
        const sync = new SyncService(store, photoFiles, currentApi);
        setData({ store, sync, projects: new ProjectsPresenter(store, sync) });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : mobileText().couldNotOpenDatabase));
  }, []);
  return { data, error };
}

type Tab = 'projects' | 'settings';

export default function App() {
  const [tab, setTab] = useState<Tab>('projects');
  const [project, setProject] = useState<LocalProject | null>(null);
  const { data, error } = useLocalData();

  useEffect(() => {
    // Settings may have just been saved: rebuild the client when switching tabs.
    void reloadApiClient();
  }, [tab]);

  const projectPresenter = useMemo(
    () =>
      data && project
        ? new ProjectPresenter(project.localId, data.store, photoFiles, data.sync, currentApi)
        : null,
    [data, project],
  );

  function renderProjects() {
    if (!data) {
      return (
        <View style={styles.notice}>
          <Text style={error ? styles.errorText : styles.noticeText}>{error || mobileText().opening}</Text>
        </View>
      );
    }
    if (projectPresenter) {
      return (
        <ProjectScreen
          presenter={projectPresenter}
          picker={expoPhotoPicker}
          remotePhoto={remotePhoto}
          onBack={() => setProject(null)}
        />
      );
    }
    return <ProjectsScreen presenter={data.projects} onOpen={setProject} />;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root}>
        <View style={styles.content}>
          {tab === 'settings' ? <SettingsScreen presenter={settingsPresenter} /> : renderProjects()}
        </View>
        <View style={styles.tabs}>
          <View style={styles.tab}>
            <Button label={mobileText().projectsTab} onPress={() => setTab('projects')} secondary={tab !== 'projects'} />
          </View>
          <View style={styles.tab}>
            <Button label={mobileText().settingsTab} onPress={() => setTab('settings')} secondary={tab !== 'settings'} />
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
  errorText: { color: colors.error, fontSize: 16 },
});
