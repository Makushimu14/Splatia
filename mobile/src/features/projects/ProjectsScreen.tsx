import { useEffect, useState } from 'react';
import { Alert, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { coreText, type LocalProject, type ProjectSummary, type ProjectsPresenter } from '@splatia/core';
import { mobileText } from '../../i18n/mobileText';
import { Button, colors } from '../../ui/components';
import { usePresenter } from '../usePresenter';

interface Props {
  presenter: ProjectsPresenter;
  onOpen: (project: LocalProject) => void;
}

function describe({ project, photoCount, waitingCount }: ProjectSummary): string {
  const text = mobileText();
  const photos = coreText().photos(photoCount);
  if (waitingCount > 0) return `${photos} · ${text.waitingToSend(waitingCount)}`;
  return `${photos} · ${project.remoteId === null ? text.onlyOnThisPhone : text.allSent}`;
}

export function ProjectsScreen({ presenter, onOpen }: Props) {
  const state = usePresenter(presenter);
  const [name, setName] = useState('');
  const text = mobileText();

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
    const text = mobileText();
    Alert.alert(text.deleteProjectTitle(project.name), text.deleteProjectBody(project.remoteId !== null), [
      { text: text.cancel, style: 'cancel' },
      { text: text.delete, style: 'destructive', onPress: () => void presenter.remove(project.localId) },
    ]);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{text.projectsTitle}</Text>

      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder={text.newProjectName}
          placeholderTextColor="#888888"
          returnKeyType="done"
          onSubmitEditing={() => void createProject()}
          accessibilityLabel={text.newProjectName}
        />
        <Button label={text.create} onPress={() => void createProject()} />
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
            {state.loading ? text.loading : text.noProjectYet}
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.item}
            onPress={() => onOpen(item.project)}
            onLongPress={() => confirmDelete(item.project)}
            accessibilityRole="button"
            accessibilityHint={text.longPressToDelete}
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
