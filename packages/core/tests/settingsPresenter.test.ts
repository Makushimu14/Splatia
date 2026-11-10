import { describe, expect, it, vi } from 'vitest';
import type { ConnectionResult } from '../src/connectionTester';
import type { SettingsGateway } from '../src/settingsGateway';
import { SettingsPresenter } from '../src/settingsPresenter';
import type { ServerSettings } from '../src/types';

function makeGateway(overrides: Partial<SettingsGateway> = {}): SettingsGateway {
  return {
    load: vi.fn(async () => ({ serverUrl: 'http://localhost:8000', apiToken: '' })),
    save: vi.fn(async (s: ServerSettings) => s),
    testConnection: vi.fn(
      async (): Promise<ConnectionResult> => ({ ok: true, serverVersion: '0.1.0' }),
    ),
    ...overrides,
  };
}

describe('SettingsPresenter', () => {
  it('loads the stored settings on init', async () => {
    const presenter = new SettingsPresenter(makeGateway());
    const states: string[] = [];
    presenter.subscribe((s) => states.push(s.serverUrl));
    await presenter.init();
    expect(states.at(-1)).toBe('http://localhost:8000');
  });

  it('tests the connection with the edited values and shows the version', async () => {
    const gateway = makeGateway();
    const presenter = new SettingsPresenter(gateway);
    let last = { status: '', message: '' };
    presenter.subscribe((s) => (last = s));
    presenter.setServerUrl('http://pc:8000');
    presenter.setApiToken('tok');
    await presenter.testConnection();
    expect(gateway.testConnection).toHaveBeenCalledWith({
      serverUrl: 'http://pc:8000',
      apiToken: 'tok',
    });
    expect(last.status).toBe('success');
    expect(last.message).toContain('0.1.0');
  });

  it('shows the failure reason when the test fails', async () => {
    const presenter = new SettingsPresenter(
      makeGateway({
        testConnection: async () => ({ ok: false, reason: 'unauthorized', message: 'Invalid access token' }),
      }),
    );
    let last = { status: '', message: '' };
    presenter.subscribe((s) => (last = s));
    await presenter.testConnection();
    expect(last).toMatchObject({ status: 'error', message: 'Invalid access token' });
  });

  it('is in testing state while the request is pending', async () => {
    let resolve!: (r: ConnectionResult) => void;
    const presenter = new SettingsPresenter(
      makeGateway({ testConnection: () => new Promise((r) => (resolve = r)) }),
    );
    let status = '';
    presenter.subscribe((s) => (status = s.status));
    const pending = presenter.testConnection();
    expect(status).toBe('testing');
    resolve({ ok: true, serverVersion: '1' });
    await pending;
    expect(status).toBe('success');
  });

  it('applies the normalized values returned by save', async () => {
    const presenter = new SettingsPresenter(
      makeGateway({ save: async () => ({ serverUrl: 'http://pc:8000', apiToken: 'tok' }) }),
    );
    let last = { serverUrl: '', status: '' };
    presenter.subscribe((s) => (last = s));
    presenter.setServerUrl(' http://pc:8000/ ');
    await presenter.save();
    expect(last).toMatchObject({ serverUrl: 'http://pc:8000', status: 'success' });
  });

  it('shows the error when saving an invalid address', async () => {
    const presenter = new SettingsPresenter(
      makeGateway({
        save: async () => {
          throw new Error('Invalid server address: oops');
        },
      }),
    );
    let last = { status: '', message: '' };
    presenter.subscribe((s) => (last = s));
    await presenter.save();
    expect(last).toMatchObject({ status: 'error', message: 'Invalid server address: oops' });
  });

  it('clears the previous message when the user edits a field', async () => {
    const presenter = new SettingsPresenter(makeGateway());
    let last = { status: '', message: '' };
    presenter.subscribe((s) => (last = s));
    await presenter.testConnection();
    presenter.setServerUrl('http://other:8000');
    expect(last).toMatchObject({ status: 'idle', message: '' });
  });
});
