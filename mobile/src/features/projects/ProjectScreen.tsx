import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ProjectDetailPresenter, UploadItem } from '@splatia/core';
import type { PhotoPicker } from '../../media/photoPicker';
import { Button, colors } from '../../ui/components';
import { usePresenter } from '../usePresenter';

interface Props {
  projectName: string;
  presenter: ProjectDetailPresenter;
  picker: PhotoPicker;
  onBack: () => void;
}

const STATUS_LABEL: Record<UploadItem['status'], string> = {
  pending: 'waiting',
  uploading: 'uploading…',
  done: 'sent',
  error: 'failed',
};

export function ProjectScreen({ projectName, presenter, picker, onBack }: Props) {
  const state = usePresenter(presenter);

  const toSend = state.items.filter((i) => i.status === 'pending' || i.status === 'error').length;
  const gpsCount = state.items.filter((i) => i.hasGps).length;

  async function choosePhotos() {
    const { photos, skipped } = await picker.pick();
    presenter.addPhotos(photos, skipped);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Button label="‹ Projects" onPress={onBack} secondary />
      <Text style={styles.title}>{projectName}</Text>

      <Button label="Choose photos" onPress={() => void choosePhotos()} disabled={state.uploading} />

      {state.items.length > 0 && (
        <Text style={styles.muted}>
          {state.items.length} selected · {gpsCount} with GPS (GPS is optional)
        </Text>
      )}

      {state.items.map((item) => (
        <View key={item.id} style={styles.itemBlock}>
          <View style={styles.item}>
            <Text style={styles.itemName} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={[styles.itemStatus, item.status === 'error' && styles.error]}>
              {STATUS_LABEL[item.status]}
            </Text>
          </View>
          {item.status === 'error' && item.error !== '' && (
            <Text style={styles.error}>{item.error}</Text>
          )}
        </View>
      ))}

      <Button
        label={toSend > 0 ? `Send ${toSend} photo${toSend === 1 ? '' : 's'}` : 'Send photos'}
        onPress={() => void presenter.uploadAll()}
        disabled={state.uploading || toSend === 0}
      />

      <View style={styles.separator} />

      <Button label="Generate 3D model" onPress={() => void presenter.startJob()} />
      <Button label="Refresh status" onPress={() => void presenter.refreshJob()} secondary />

      {state.job && (
        <Text style={styles.jobText}>
          Generation: {state.job.status} ({Math.round(state.job.progress * 100)}%)
          {state.job.error ? ` — ${state.job.error}` : ''}
        </Text>
      )}
      {state.error !== '' && <Text style={styles.error}>{state.error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12, backgroundColor: colors.background, flexGrow: 1 },
  title: { fontSize: 22, fontWeight: '600', color: colors.text },
  muted: { color: colors.muted },
  itemBlock: { gap: 2 },
  item: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  itemName: { flex: 1, color: colors.text },
  itemStatus: { color: colors.muted },
  error: { color: colors.error },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 8 },
  jobText: { color: colors.text },
});
