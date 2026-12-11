import { useEffect, useState } from 'react';
import { Alert, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  coreText,
  type LocalProject,
  type Palette,
  type ProjectSummary,
  type ProjectsPresenter,
} from '@splatia/core';
import { mobileText } from '../../i18n/mobileText';
import { Button, RADIUS } from '../../ui/components';
import { useStyles, useTheme } from '../../ui/theme';
import { usePresenter } from '../usePresenter';

interface Props {
  presenter: ProjectsPresenter;
  onOpen: (project: LocalProject) => void;
}

/** Second line of a project: its photos, and where they are. */
function describe({ project, photoCount, waitingCount }: ProjectSummary): string {
  const text = mobileText();
  const photos = coreText().photos(photoCount);
  if (waitingCount > 0) return photos; // the badge says how many are left to send
  return `${photos} · ${project.remoteId === null ? text.onlyOnThisPhone : text.allSent}`;
}

export function ProjectsScreen({ presenter, onOpen }: Props) {
  const state = usePresenter(presenter);
  const [name, setName] = useState('');
  const { palette } = useTheme();
  const styles = useStyles(makeStyles);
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
    Alert.alert(text.deleteProjectTitle(project.name), text.deleteProjectBody(project.remoteId !== null), [
      { text: text.cancel, style: 'cancel' },
      { text: text.delete, style: 'destructive', onPress: () => void presenter.remove(project.localId) },
    ]);
  }

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.container}
      data={state.projects}
      keyExtractor={(summary) => summary.project.localId}
      refreshing={state.syncing}
      // Pull down: fetch from the server what this phone does not have.
      onRefresh={() => void presenter.refreshFromServer()}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {text.projectsTitle}
          </Text>
          <View style={styles.createRow}>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder={text.newProjectName}
              placeholderTextColor={palette.muted}
              returnKeyType="done"
              onSubmitEditing={() => void createProject()}
              accessibilityLabel={text.newProjectName}
            />
            <Button label={text.create} onPress={() => void createProject()} />
          </View>
          {state.error !== '' && <Text style={styles.error}>{state.error}</Text>}
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>{state.loading ? text.loading : text.noProjectYet}</Text>
      }
      renderItem={({ item }) => (
        <Pressable
          style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          onPress={() => onOpen(item.project)}
          onLongPress={() => confirmDelete(item.project)}
          accessibilityRole="button"
          accessibilityHint={text.longPressToDelete}
        >
          <View style={styles.itemText}>
            <Text style={styles.itemName} numberOfLines={1}>
              {item.project.name}
            </Text>
            <Text style={styles.itemMeta}>{describe(item)}</Text>
          </View>
          {item.waitingCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{text.waitingToSend(item.waitingCount)}</Text>
            </View>
          )}
          <Text style={styles.chevron} importantForAccessibility="no">
            ›
          </Text>
        </Pressable>
      )}
    />
  );
}

const makeStyles = (p: Palette) =>
  StyleSheet.create({
    list: { flex: 1, backgroundColor: p.background },
    container: { padding: 20, gap: 10 },
    header: { gap: 14, marginBottom: 6 },
    title: { fontSize: 30, fontWeight: '800', color: p.text, marginTop: 8 },
    createRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    input: {
      flex: 1,
      borderWidth: 1,
      borderColor: p.border,
      borderRadius: 12,
      paddingVertical: 11,
      paddingHorizontal: 12,
      fontSize: 16,
      color: p.text,
      backgroundColor: p.surface,
    },
    error: { color: p.error },
    empty: { color: p.muted, marginTop: 24, textAlign: 'center', lineHeight: 21 },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 16,
      borderRadius: RADIUS,
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    pressed: { opacity: 0.7 },
    itemText: { flex: 1, gap: 3 },
    itemName: { fontSize: 17, fontWeight: '600', color: p.text },
    itemMeta: { color: p.muted, fontSize: 14 },
    badge: {
      borderRadius: 999,
      paddingVertical: 3,
      paddingHorizontal: 9,
      borderWidth: 1,
      borderColor: p.accent,
    },
    badgeText: { color: p.accent, fontSize: 12, fontWeight: '700' },
    chevron: { color: p.muted, fontSize: 26, marginTop: -2 },
  });
