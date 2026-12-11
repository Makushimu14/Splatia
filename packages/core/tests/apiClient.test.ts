import { afterEach, describe, expect, it } from 'vitest';
import { ApiClient, ApiError } from '../src/apiClient';
import { setLocale } from '../src/i18n/locale';
import { fakeFetch, json } from './helpers';

const settings = { serverUrl: 'http://srv:8000', apiToken: 'secret' };

describe('ApiClient', () => {
  afterEach(() => setLocale('en'));

  it('does not send the token to /health', async () => {
    const { fetch, calls } = fakeFetch({
      'GET /health': () => json({ status: 'ok', version: '0.1.0' }),
    });
    const health = await new ApiClient(settings, fetch).getHealth();
    expect(health.version).toBe('0.1.0');
    expect(calls[0]?.init?.headers).not.toHaveProperty('Authorization');
  });

  it('asks the server for its messages in the app’s language', async () => {
    const { fetch, calls } = fakeFetch({ 'GET /projects': () => json([]) });
    await new ApiClient(settings, fetch).listProjects();
    expect(calls[0]?.init?.headers).toMatchObject({ 'Accept-Language': 'en' });
    setLocale('fr');
    await new ApiClient(settings, fetch).listProjects();
    expect(calls[1]?.init?.headers).toMatchObject({ 'Accept-Language': 'fr' });
  });

  it('sends the bearer token on authenticated calls', async () => {
    const { fetch, calls } = fakeFetch({ 'GET /projects': () => json([]) });
    await new ApiClient(settings, fetch).listProjects();
    expect(calls[0]?.init?.headers).toMatchObject({ Authorization: 'Bearer secret' });
  });

  it('creates a project with a JSON body', async () => {
    const project = { id: '1', name: 'Train', createdAt: 'x', photoCount: 0, modelAvailable: false };
    const { fetch, calls } = fakeFetch({ 'POST /projects': () => json(project, 201) });
    const created = await new ApiClient(settings, fetch).createProject('Train');
    expect(created.id).toBe('1');
    expect(calls[0]?.init?.body).toBe(JSON.stringify({ name: 'Train' }));
  });

  describe('uploadPhoto', () => {
    const photo = { id: 'p', projectId: '1', filename: 'a.jpg', location: null };
    const file = new Blob(['x'], { type: 'image/jpeg' });

    it('sends the file and GPS as multipart without a JSON content type', async () => {
      const { fetch, calls } = fakeFetch({ 'POST /projects/1/photos': () => json(photo, 201) });
      await new ApiClient(settings, fetch).uploadPhoto('1', file, {
        latitude: 48.85,
        longitude: 2.35,
        altitude: 35,
      });
      const form = calls[0]?.init?.body as FormData;
      expect(form).toBeInstanceOf(FormData);
      expect(form.get('file')).toBeInstanceOf(Blob);
      expect(form.get('latitude')).toBe('48.85');
      expect(form.get('longitude')).toBe('2.35');
      expect(form.get('altitude')).toBe('35');
      expect(calls[0]?.init?.headers).not.toHaveProperty('Content-Type');
      expect(calls[0]?.init?.headers).toMatchObject({ Authorization: 'Bearer secret' });
    });

    it('converts a local descriptor with the platform converter and keeps its file name', async () => {
      const { fetch, calls } = fakeFetch({ 'POST /projects/1/photos': () => json(photo, 201) });
      const converted: string[] = [];
      const client = new ApiClient(settings, fetch, (descriptor) => {
        converted.push(descriptor.uri);
        return new Blob(['bytes'], { type: descriptor.type });
      });
      await client.uploadPhoto('1', { uri: 'file:///cache/x.jpeg', name: 'IMG_1.jpg', type: 'image/jpeg' });
      expect(converted).toEqual(['file:///cache/x.jpeg']);
      const sent = (calls[0]?.init?.body as FormData).get('file') as File;
      expect(sent.name).toBe('IMG_1.jpg');
    });

    it('omits the GPS fields when the photo has no location', async () => {
      const { fetch, calls } = fakeFetch({ 'POST /projects/1/photos': () => json(photo, 201) });
      await new ApiClient(settings, fetch).uploadPhoto('1', file, null);
      const form = calls[0]?.init?.body as FormData;
      expect(form.has('latitude')).toBe(false);
      expect(form.has('longitude')).toBe(false);
      expect(form.has('altitude')).toBe(false);
    });

    it('omits the altitude when only the position is known', async () => {
      const { fetch, calls } = fakeFetch({ 'POST /projects/1/photos': () => json(photo, 201) });
      await new ApiClient(settings, fetch).uploadPhoto('1', file, { latitude: 1, longitude: 2 });
      const form = calls[0]?.init?.body as FormData;
      expect(form.get('latitude')).toBe('1');
      expect(form.has('altitude')).toBe(false);
    });
  });

  it('sends the clientId when creating a project, and omits it otherwise', async () => {
    const project = { id: '1', name: 'T', createdAt: 'x', photoCount: 0, modelAvailable: false };
    const { fetch, calls } = fakeFetch({ 'POST /projects': () => json(project, 201) });
    const client = new ApiClient(settings, fetch);
    await client.createProject('T', 'local-1');
    await client.createProject('T');
    expect(calls[0]?.init?.body).toBe(JSON.stringify({ name: 'T', clientId: 'local-1' }));
    expect(calls[1]?.init?.body).toBe(JSON.stringify({ name: 'T' }));
  });

  it('asks for a generation quality only when one is chosen', async () => {
    const job = { id: 'j', projectId: '1', status: 'queued', progress: 0, quality: 'fast' };
    const { fetch, calls } = fakeFetch({ 'POST /projects/1/job': () => json(job, 202) });
    const client = new ApiClient(settings, fetch);
    expect(await client.startJob('1', 'fast')).toEqual(job);
    await client.startJob('1');
    expect(calls[0]?.init?.body).toBe(JSON.stringify({ quality: 'fast' }));
    expect(calls[1]?.init?.body).toBeUndefined();
  });

  it('sends the clientId with a photo', async () => {
    const photo = { id: 'p', projectId: '1', filename: 'a.jpg' };
    const { fetch, calls } = fakeFetch({ 'POST /projects/1/photos': () => json(photo, 201) });
    await new ApiClient(settings, fetch).uploadPhoto('1', new Blob(['x']), null, 'local-9');
    expect((calls[0]?.init?.body as FormData).get('clientId')).toBe('local-9');
  });

  it('lists the photos of a project', async () => {
    const photos = [{ id: 'p', projectId: '1', filename: 'a.jpg', clientId: 'c' }];
    const { fetch } = fakeFetch({ 'GET /projects/1/photos': () => json(photos) });
    expect(await new ApiClient(settings, fetch).listPhotos('1')).toEqual(photos);
  });

  it('gives an authenticated source for a stored photo', () => {
    expect(new ApiClient(settings).photoSource('a b', 'x/y')).toEqual({
      uri: 'http://srv:8000/projects/a%20b/photos/x%2Fy/file',
      headers: { Authorization: 'Bearer secret' },
    });
  });

  it('gives where to load the small version of a photo', () => {
    expect(new ApiClient(settings).photoThumbnailSource('a b', 'x/y')).toEqual({
      uri: 'http://srv:8000/projects/a%20b/photos/x%2Fy/thumbnail',
      headers: { Authorization: 'Bearer secret' },
    });
  });

  it('downloads the model as bytes', async () => {
    const { fetch, calls } = fakeFetch({
      'GET /projects/a%2Fb/model': () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }),
    });
    const bytes = await new ApiClient(settings, fetch).downloadModel('a/b');
    expect([...new Uint8Array(bytes)]).toEqual([1, 2, 3]);
    expect((calls[0]?.init?.headers as Record<string, string>)['Authorization']).toBe('Bearer secret');
  });

  it('reports a missing model with the server message', async () => {
    const { fetch } = fakeFetch({
      'GET /projects/1/model': () => json({ detail: 'model not available' }, 404),
    });
    await expect(new ApiClient(settings, fetch).downloadModel('1')).rejects.toMatchObject({
      message: 'model not available',
      status: 404,
    });
  });

  it('handles 204 responses', async () => {
    const { fetch } = fakeFetch({
      'DELETE /projects/1': () => new Response(null, { status: 204 }),
    });
    await expect(new ApiClient(settings, fetch).deleteProject('1')).resolves.toBeUndefined();
  });

  it('deletes a photo of a project, with a 404 for one already gone', async () => {
    const { fetch } = fakeFetch({
      'DELETE /projects/a%2Fb/photos/x%20y': () => new Response(null, { status: 204 }),
      'DELETE /projects/a%2Fb/photos/gone': () => json({ detail: 'photo gone not found' }, 404),
    });
    const client = new ApiClient(settings, fetch);
    await expect(client.deletePhoto('a/b', 'x y')).resolves.toBeUndefined();
    await expect(client.deletePhoto('a/b', 'gone')).rejects.toMatchObject({ status: 404 });
  });

  it('exposes the server error detail and status', async () => {
    const { fetch } = fakeFetch({ 'POST /projects/1/job': () => json({ detail: 'busy' }, 409) });
    await expect(new ApiClient(settings, fetch).startJob('1')).rejects.toMatchObject({
      message: 'busy',
      status: 409,
    });
  });

  it('explains FastAPI validation errors', async () => {
    const detail = [{ loc: ['body', 'file'], msg: 'Field required', type: 'missing' }];
    const { fetch } = fakeFetch({ 'POST /projects/1/photos': () => json({ detail }, 422) });
    const file = new Blob(['x']);
    await expect(new ApiClient(settings, fetch).uploadPhoto('1', file)).rejects.toMatchObject({
      message: 'file: Field required (422)',
      status: 422,
    });
  });

  it('wraps network failures', async () => {
    const failing = async () => {
      throw new TypeError('network down');
    };
    await expect(new ApiClient(settings, failing).listProjects()).rejects.toBeInstanceOf(ApiError);
  });
});
