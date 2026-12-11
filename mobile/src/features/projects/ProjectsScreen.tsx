import { useEffect, useState } from 'react';
import { Alert, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { LocalProject, ProjectSummary, ProjectsPresenter } from '@splatia/core';
import { Button, colors } from '../../ui/components';
import { usePresenter } from '../usePresenter';

interface Props {
  presenter: ProjectsPresenter;
  onOpen: (project: LocalProject) => void;
}

function describe({ project, photoCount, waitingCount }: ProjectSummary): string {
  const photos = `${photoCount} photo${photoCount === 1 ? '' : 's'}`;
  if (waitingCount > 0) return `${photos} · ${waitingCount} to send`;
  return project.remoteId === null ? `${photos} · only on this phone` : `${photos} · all sent`;
}

export function ProjectsScreen({ presenter, onOpen }: Props) {
  const state = usePresenter(presenter);
  const [name, setName] = useState('');

  useEffect(() => {
    void presenter.load();
  }, [presenter]);

  async function createProject() {
    Keyboard.dismiss();
    const project = await presenter.create(name);
    if (project) {
      setName('');
      onOpen(project);
    }
  }

  function confirmDelete(project: LocalProject) {
    const where = project.remoteId === null ? 'from this phone' : 'from this phone and the server';
    Alert.alert(`Delete "${project.name}"?`, `Its photos will be deleted ${where}. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void presenter.remove(project.localId) },
    ]);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Projects</Text>

      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="New project name"
          placeholderTextColor="#888888"
          returnKeyType="done"
          onSubmitEditing={() => void createProject()}
          accessibilityLabel="New project name"
        />
        <Button label="Create" onPress={() => void createProject()} />
      </View>

      {state.error !== '' && <Text style={styles.error}>{state.error}</Text>}

      <FlatList
        data={state.projects}
        keyExtractor={(summary) => summary.project.localId}
        refreshing={state.syncing}
        // Pull down: fetch from the server what this phone does not have.
        onRefresh={() => void presenter.refreshFromServer()}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {state.loading ? 'Loading…' : 'No project yet. Pull down to get the server’s projects.'}
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.item}
            onPress={() => onOpen(item.project)}
            onLongPress={() => confirmDelete(item.project)}
            accessibilityRole="button"
            accessibilityHint="Long press to delete"
          >
            <Text style={styles.itemName}>{item.project.name}</Text>
            <Text style={[styles.itemMeta, item.waitingCount > 0 && styles.waiting]}>{describe(item)}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12, backgroundColor: colors.background },
  title: { fontSize: 22, fontWeight: '600', color: colors.text },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.background,
  },
  error: { color: colors.error },
  empty: { color: colors.muted, marginTop: 16 },
  item: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  itemName: { fontSize: 16, color: colors.text },
  itemMeta: { color: colors.muted, marginTop: 2 },
  waiting: { color: colors.primary },
});
