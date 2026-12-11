import { describe, expect, it } from 'vitest';
import { photoSources, type RemotePhotoSource } from '../src/features/projects/photoSources';

const remote: RemotePhotoSource = (project, photo) => ({
  thumbnail: { uri: `srv/${project}/${photo}/thumbnail` },
  full: { uri: `srv/${project}/${photo}/file` },
});

describe('photoSources', () => {
  it('reads a photo on this phone from its file, never from the server', () => {
    expect(photoSources({ localUri: 'file:///a.jpg', remoteId: 'r1' }, 'p1', remote)).toEqual([
      { uri: 'file:///a.jpg' },
    ]);
  });

  it('loads a photo only on the server as a thumbnail, then the full photo', () => {
    expect(photoSources({ localUri: null, remoteId: 'r1' }, 'p1', remote)).toEqual([
      { uri: 'srv/p1/r1/thumbnail' },
      { uri: 'srv/p1/r1/file' },
    ]);
  });

  it('has nothing to show without a server copy or server settings', () => {
    expect(photoSources({ localUri: null, remoteId: null }, 'p1', remote)).toEqual([]);
    expect(photoSources({ localUri: null, remoteId: 'r1' }, null, remote)).toEqual([]);
    expect(photoSources({ localUri: null, remoteId: 'r1' }, 'p1', () => null)).toEqual([]);
  });
});
