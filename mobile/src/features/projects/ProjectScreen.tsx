import { useEffect } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AddProgress, LocalPhoto, PhotoSyncStatus, ProjectPresenter } from '@splatia/core';
import type { PhotoPicker } from '../../media/photoPicker';
import { Button, colors } from '../../ui/components';
import { usePresenter } from '../usePresenter';
import { FallbackImage } from './FallbackImage';
import { jobLabel } from './jobLabel';
import { photoSources, type RemotePhotoSource } from './photoSources';

interface Props {
  presenter: ProjectPresenter;
  picker: PhotoPicker;
  remotePhoto: RemotePhotoSource;
  onBack: () => void;
}

const STATUS_LABEL: Record<PhotoSyncStatus, string> = {
  pending: 'waiting to be sent',
  uploaded: 'on the server',
  failed: 'not sent',
};

export type { RemotePhotoSource };

function addingLabel({ done, total }: AddProgress): string {
  return total === 0 ? 'Preparing the photos…' : `Adding photos… ${done} / ${total}`;
}

export function ProjectScreen({ presenter, picker, remotePhoto, onBack }: Props) {
  const state = usePresenter(presenter);

  useEffect(() => {
    // Shows what the server already has; offline, the phone's own list is enough.
    void presenter.refreshFromServer(true);
    // Keeps the generation status up to date while this screen is open.
    void presenter.watchJob();
    return () => presenter.stopWatching();
  }, [presenter]);

  const toSend = state.photos.filter((p) => p.status !== 'uploaded').length;
  const gpsCount = state.photos.filter((p) => p.location !== null).length;
  const remoteProjectId = state.project?.remoteId ?? null;

  function confirmDelete(photo: LocalPhoto) {
    const where = photo.status === 'uploaded' ? 'from this phone and the server' : 'from this phone';
    Alert.alert(`Delete ${photo.fileName}?`, `The photo will be removed ${where}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void presenter.deletePhoto(photo.localId) },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Button label="‹ Projects" onPress={onBack} secondary />
      <Text style={styles.title}>{state.project?.name ?? ''}</Text>

      <Button
        label="Add photos"
        onPress={() => void presenter.pickAndAdd(() => picker.pick())}
        disabled={state.busy}
      />
      {state.adding && (
        <View style={styles.adding} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.addingText}>{addingLabel(state.adding)}</Text>
        </View>
      )}
      <Text style={styles.muted}>
        Photos are kept on the phone until they are sent: no network needed here. Long press a
        photo to delete it.
      </Text>

      {state.photos.length > 0 && (
        <Text style={styles.muted}>
          {state.photos.length} photo{state.photos.length === 1 ? '' : 's'} · {gpsCount} with GPS (optional)
        </Text>
      )}

      {state.photos.map((photo) => {
        return (
          <Pressable
            key={photo.localId}
            style={styles.item}
            onLongPress={() => confirmDelete(photo)}
            disabled={state.busy}
            accessibilityHint="Long press to delete"
          >
            <FallbackImage
              // A new key restarts the attempts when the photo's sources change (sent, settings).
              key={`${photo.localUri ?? ''}|${remoteProjectId ?? ''}|${photo.remoteId ?? ''}`}
              sources={photoSources(photo, remoteProjectId, remotePhoto)}
              style={styles.thumb}
              placeholderStyle={[styles.thumb, styles.noThumb]}
            />
            <View style={styles.itemText}>
              <Text style={styles.itemName} numberOfLines={1}>
                {photo.fileName}
              </Text>
              <Text style={[styles.itemStatus, photo.status === 'failed' && styles.error]}>
                {STATUS_LABEL[photo.status]}
                {photo.status === 'failed' && photo.error ? ` — ${photo.error}` : ''}
              </Text>
            </View>
          </Pressable>
        );
      })}

      <Button
        label={toSend > 0 ? `Send ${toSend} photo${toSend === 1 ? '' : 's'}` : 'Everything is sent'}
        onPress={() => void presenter.sendWaiting()}
        disabled={state.busy || toSend === 0}
      />
      <Button label="Check the server" onPress={() => void presenter.refreshFromServer()} secondary />

      {state.message !== '' && <Text style={styles.success}>{state.message}</Text>}
      {state.error !== '' && <Text style={styles.error}>{state.error}</Text>}

      <View style={styles.separator} />

      <Text style={styles.sectionTitle}>3D model</Text>
      <Text style={styles.muted}>
        Quick preview: a few minutes, to check the photos are enough. Best quality: several
        times longer, for the final model.
      </Text>
      <Button label="Quick preview" onPress={() => void presenter.startJob('fast')} />
      <Button label="Best quality" onPress={() => void presenter.startJob('final')} />
      <Button label="Refresh status" onPress={() => void presenter.refreshJob()} secondary />

      {state.job && (
        <Text style={styles.jobText}>{jobLabel(state.job)}</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12, backgroundColor: colors.background, flexGrow: 1 },
  title: { fontSize: 22, fontWeight: '600', color: colors.text },
  muted: { color: colors.muted },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  adding: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addingText: { color: colors.text },
  thumb: { width: 56, height: 56, borderRadius: 6 },
  noThumb: { backgroundColor: colors.border },
  itemText: { flex: 1, gap: 2 },
  itemName: { color: colors.text },
  itemStatus: { color: colors.muted },
  success: { color: colors.success },
  error: { color: colors.error },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 8 },
  jobText: { color: colors.text },
  sectionTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
});
