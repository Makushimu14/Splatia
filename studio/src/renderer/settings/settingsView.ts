import type { SettingsPresenter, SettingsState } from './SettingsPresenter';

/** Thin DOM binding: no logic, everything is delegated to the presenter. */
export function mountSettingsView(root: HTMLElement, presenter: SettingsPresenter): void {
  root.innerHTML = `
    <form id="settings-form" class="card">
      <h1>Server settings</h1>
      <label>Server address
        <input id="server-url" type="url" placeholder="http://localhost:8000" autocomplete="off" />
      </label>
      <label>Access token
        <input id="api-token" type="password" autocomplete="off" />
      </label>
      <div class="actions">
        <button type="button" id="test-btn">Test connection</button>
        <button type="submit" id="save-btn">Save</button>
      </div>
      <p id="status" role="status"></p>
    </form>`;

  const form = root.querySelector<HTMLFormElement>('#settings-form')!;
  const url = root.querySelector<HTMLInputElement>('#server-url')!;
  const token = root.querySelector<HTMLInputElement>('#api-token')!;
  const testBtn = root.querySelector<HTMLButtonElement>('#test-btn')!;
  const status = root.querySelector<HTMLElement>('#status')!;

  url.addEventListener('input', () => presenter.setServerUrl(url.value));
  token.addEventListener('input', () => presenter.setApiToken(token.value));
  testBtn.addEventListener('click', () => void presenter.testConnection());
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void presenter.save();
  });

  presenter.subscribe((state: SettingsState) => {
    if (url.value !== state.serverUrl) url.value = state.serverUrl;
    if (token.value !== state.apiToken) token.value = state.apiToken;
    testBtn.disabled = state.status === 'testing';
    status.textContent = state.message;
    status.dataset['status'] = state.status;
  });
}
