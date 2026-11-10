import { useEffect, useState } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Project, ProjectsPresenter } from '@splatia/core';
import { Button, colors } from '../../ui/components';
import { usePresenter } from '../usePresenter';

interface Props {
  presenter: ProjectsPresenter;
  onOpen: (project: Project) => void;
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
        keyExtractor={(project) => project.id}
        refreshing={state.loading}
        onRefresh={() => void presenter.load()}
        ListEmptyComponent={
          <Text style={styles.empty}>{state.loading ? 'Loading…' : 'No project yet.'}</Text>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.item} onPress={() => onOpen(item)} accessibilityRole="button">
            <Text style={styles.itemName}>{item.name}</Text>
            <Text style={styles.itemMeta}>
              {item.photoCount} photo{item.photoCount === 1 ? '' : 's'}
              {item.modelAvailable ? ' · 3D model ready' : ''}
            </Text>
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
});
