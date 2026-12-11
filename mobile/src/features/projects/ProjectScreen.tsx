import { useEffect } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AddProgress, LocalPhoto, Palette, ProjectPresenter } from '@splatia/core';
import { mobileText } from '../../i18n/mobileText';
import type { PhotoPicker } from '../../media/photoPicker';
import { Button, Card, ProgressBar } from '../../ui/components';
import { useStyles, useTheme } from '../../ui/theme';
import { usePresenter } from '../usePresenter';
import { FallbackImage } from './FallbackImage';
import { jobLabel } from './jobLabel';
import { photoSources, type RemotePhotoSource } from './photoSources';
import { photoStatusColor, presentStatuses } from './photoStatus';

interface Props {
  presenter: ProjectPresenter;
  picker: PhotoPicker;
  remotePhoto: RemotePhotoSource;
  onBack: () => void;
}

export type { RemotePhotoSource };

function addingLabel({ done, total }: AddProgress): string {
  const text = mobileText();
  return total === 0 ? text.preparingPhotos : text.addingPhotos(done, total);
}

export function ProjectScreen({ presenter, picker, remotePhoto, onBack }: Props) {
  const state = usePresenter(presenter);
  const { palette } = useTheme();
  const styles = useStyles(makeStyles);
  const text = mobileText();

  useEffect(() => {
    // Shows what the server already has; offline, the phone's own list is enough.
    void presenter.refreshFromServer(true);
    // Keeps the generation status up to date while this screen is open.
    void presenter.watchJob();
    return () => presenter.stopWatching();
  }, [presenter]);

  const toSend = state.photos.filter((p) => p.status !== 'uploaded').length;
  const gpsCount = state.photos.filter((p) => p.location !== null).length;
  const failed = state.photos.filter((p) => p.status === 'failed');
  const remoteProjectId = state.project?.remoteId ?? null;
  const job = state.job;
  const jobActive = job !== null && (job.status === 'queued' || job.status === 'running');

  function confirmDelete(photo: LocalPhoto) {
    Alert.alert(text.deletePhotoTitle(photo.fileName), text.deletePhotoBody(photo.status === 'uploaded'), [
      { text: text.cancel, style: 'cancel' },
      { text: text.delete, style: 'destructive', onPress: () => void presenter.deletePhoto(photo.localId) },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Pressable onPress={onBack} accessibilityRole="button" hitSlop={12} style={styles.back}>
        <Text style={styles.backText}>{text.backToProjects}</Text>
      </Pressable>
      <Text style={styles.title} accessibilityRole="header">
        {state.project?.name ?? ''}
      </Text>

      <Card title={text.photosTitle}>
        {state.photos.length > 0 && (
          <Text style={styles.muted}>{text.photoCount(state.photos.length, gpsCount)}</Text>
        )}

        <Button
          label={text.addPhotos}
          onPress={() => void presenter.pickAndAdd(() => picker.pick())}
          disabled={state.busy}
        />
        {state.adding && (
          <View style={styles.adding} accessibilityLiveRegion="polite">
            <ActivityIndicator color={palette.accent} />
            <Text style={styles.text}>{addingLabel(state.adding)}</Text>
          </View>
        )}

        {state.photos.length > 0 && (
          <View style={styles.grid}>
            {state.photos.map((photo) => (
              <Pressable
                key={photo.localId}
                style={styles.tile}
                onLongPress={() => confirmDelete(photo)}
                disabled={state.busy}
                accessibilityLabel={`${photo.fileName}, ${text.photoStatus[photo.status]}`}
                accessibilityHint={text.longPressToDelete}
              >
                <FallbackImage
                  // A new key restarts the attempts when the photo's sources change (sent, settings).
                  key={`${photo.localUri ?? ''}|${remoteProjectId ?? ''}|${photo.remoteId ?? ''}`}
                  sources={photoSources(photo, remoteProjectId, remotePhoto)}
                  style={styles.thumb}
                  placeholderStyle={[styles.thumb, styles.noThumb]}
                />
                <View style={[styles.dot, { backgroundColor: photoStatusColor(palette, photo.status) }]} />
              </Pressable>
            ))}
          </View>
        )}

        {state.photos.length > 0 && (
          <View style={styles.legend}>
            {presentStatuses(state.photos.map((p) => p.status)).map((status) => (
              <View key={status} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: photoStatusColor(palette, status) }]} />
                <Text style={styles.small}>{text.photoStatus[status]}</Text>
              </View>
            ))}
          </View>
        )}

        {failed.length > 0 && (
          <View style={styles.failures}>
            <Text style={styles.failuresTitle}>{text.notSentPhotos}</Text>
            {failed.map((photo) => (
              <Text key={photo.localId} style={styles.small} numberOfLines={2}>
                {photo.fileName}
                {photo.error ? ` — ${photo.error}` : ''}
              </Text>
            ))}
          </View>
        )}

        <Text style={styles.small}>{text.photosHelp}</Text>

        <View style={styles.row}>
          <Button
            label={toSend > 0 ? text.sendPhotos(toSend) : text.everythingSent}
            onPress={() => void presenter.sendWaiting()}
            disabled={state.busy || toSend === 0}
            grow
          />
        </View>
        <Button label={text.checkServer} onPress={() => void presenter.refreshFromServer()} secondary />

        {state.message !== '' && <Text style={styles.success}>{state.message}</Text>}
        {state.error !== '' && <Text style={styles.error}>{state.error}</Text>}
      </Card>

      <Card title={text.modelTitle}>
        <Text style={styles.small}>{text.qualityHelp}</Text>
        <View style={styles.row}>
          <Button
            label={text.quickPreview}
            onPress={() => void presenter.startJob('fast')}
            disabled={jobActive}
            secondary
            grow
          />
          <Button
            label={text.bestQuality}
            onPress={() => void presenter.startJob('final')}
            disabled={jobActive}
            grow
          />
        </View>

        {job && (
          <View style={styles.job} accessibilityLiveRegion="polite">
            <Text style={job.status === 'failed' ? styles.error : styles.text}>{jobLabel(job)}</Text>
            {jobActive && <ProgressBar value={job.progress} />}
          </View>
        )}
        <Button label={text.refreshStatus} onPress={() => void presenter.refreshJob()} secondary />
      </Card>
    </ScrollView>
  );
}

const makeStyles = (p: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: p.background },
    container: { padding: 20, gap: 16, flexGrow: 1 },
    back: { alignSelf: 'flex-start', marginTop: 4 },
    backText: { color: p.primaryText, fontSize: 16, fontWeight: '600' },
    title: { fontSize: 28, fontWeight: '800', color: p.text },
    text: { color: p.text },
    muted: { color: p.muted },
    small: { color: p.muted, fontSize: 13, lineHeight: 18 },
    row: { flexDirection: 'row', gap: 8 },
    adding: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    tile: { width: '31.9%', aspectRatio: 1 },
    thumb: { width: '100%', height: '100%', borderRadius: 10 },
    noThumb: { backgroundColor: p.surfaceAlt },
    dot: {
      position: 'absolute',
      right: 6,
      bottom: 6,
      width: 12,
      height: 12,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: p.surface,
    },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendDot: { width: 9, height: 9, borderRadius: 5 },
    failures: { gap: 4 },
    failuresTitle: { color: p.error, fontWeight: '600' },
    success: { color: p.success },
    error: { color: p.error },
    job: { gap: 8 },
  });
