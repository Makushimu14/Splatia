import { useEffect } from 'react';
import { Image, type ImageSourcePropType, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { LocalPhoto, PhotoSyncStatus, ProjectPresenter } from '@splatia/core';
import type { PhotoPicker } from '../../media/photoPicker';
import { Button, colors } from '../../ui/components';
import { usePresenter } from '../usePresenter';

/** Where to load a photo already on the server, or null when the server is not configured. */
export type RemotePhotoSource = (remoteProjectId: string, remotePhotoId: string) => ImageSourcePropType | null;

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

  async function choosePhotos() {
    const { photos, skipped } = await picker.pick();
    if (photos.length > 0 || skipped.length > 0) await presenter.addPhotos(photos, skipped);
  }

  function thumbnail(photo: LocalPhoto): ImageSourcePropType | null {
    if (photo.localUri !== null) return { uri: photo.localUri };
    if (remoteProjectId !== null && photo.remoteId !== null) return remotePhoto(remoteProjectId, photo.remoteId);
    return null;
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Button label="‹ Projects" onPress={onBack} secondary />
      <Text style={styles.title}>{state.project?.name ?? ''}</Text>

      <Button label="Add photos" onPress={() => void choosePhotos()} disabled={state.busy} />
      <Text style={styles.muted}>Photos are kept on the phone until they are sent: no network needed here.</Text>

      {state.photos.length > 0 && (
        <Text style={styles.muted}>
          {state.photos.length} photo{state.photos.length === 1 ? '' : 's'} · {gpsCount} with GPS (optional)
        </Text>
      )}

      {state.photos.map((photo) => {
        const source = thumbnail(photo);
        return (
          <View key={photo.localId} style={styles.item}>
            {source ? (
              <Image source={source} style={styles.thumb} resizeMode="cover" />
            ) : (
              <View style={[styles.thumb, styles.noThumb]} />
            )}
            <View style={styles.itemText}>
              <Text style={styles.itemName} numberOfLines={1}>
                {photo.fileName}
              </Text>
              <Text style={[styles.itemStatus, photo.status === 'failed' && styles.error]}>
                {STATUS_LABEL[photo.status]}
                {photo.status === 'failed' && photo.error ? ` — ${photo.error}` : ''}
              </Text>
            </View>
          </View>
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

      <Button label="Generate 3D model" onPress={() => void presenter.startJob()} />
      <Button label="Refresh status" onPress={() => void presenter.refreshJob()} secondary />

      {state.job && (
        <Text style={styles.jobText}>
          Generation: {state.job.status} ({Math.round(state.job.progress * 100)}%)
          {state.job.error ? ` — ${state.job.error}` : ''}
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12, backgroundColor: colors.background, flexGrow: 1 },
  title: { fontSize: 22, fontWeight: '600', color: colors.text },
  muted: { color: colors.muted },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 56, height: 56, borderRadius: 6 },
  noThumb: { backgroundColor: colors.border },
  itemText: { flex: 1, gap: 2 },
  itemName: { color: colors.text },
  itemStatus: { color: colors.muted },
  success: { color: colors.success },
  error: { color: colors.error },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 8 },
  jobText: { color: colors.text },
});
