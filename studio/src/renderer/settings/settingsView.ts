import {
  THEME_CHOICES,
  type SettingsPresenter,
  type SettingsState,
  type ThemePresenter,
} from '@splatia/core';
import { studioText } from '../studioText';

/** Thin DOM binding: no logic, everything is delegated to the presenter. */
export function mountSettingsView(
  root: HTMLElement,
  presenter: SettingsPresenter,
  theme: ThemePresenter,
): void {
  const text = studioText();
  root.innerHTML = `
    <div class="stack">
    <form id="settings-form" class="card">
      <h1>${text.serverSettings}</h1>
      <label>${text.serverAddress}
        <input id="server-url" type="url" placeholder="http://localhost:8000" autocomplete="off" />
      </label>
      <label>${text.accessToken}
        <input id="api-token" type="password" autocomplete="off" />
      </label>
      <div class="actions">
        <button type="button" id="test-btn" class="secondary">${text.testConnection}</button>
        <button type="submit" id="save-btn">${text.save}</button>
      </div>
      <p id="status" role="status"></p>
    </form>
    <section class="card">
      <h2>${text.appearance}</h2>
      <div class="segmented" role="radiogroup" aria-label="${text.appearance}">
        ${THEME_CHOICES.map(
          (choice) =>
            `<button type="button" role="radio" data-theme-choice="${choice}">${text.themeChoice[choice]}</button>`,
        ).join('')}
      </div>
    </section>
    </div>`;

  const choices = root.querySelectorAll<HTMLButtonElement>('[data-theme-choice]');
  choices.forEach((button) =>
    button.addEventListener('click', () => {
      const choice = THEME_CHOICES.find((c) => c === button.dataset['themeChoice']);
      if (choice) void theme.choose(choice);
    }),
  );
  theme.subscribe(({ choice }) => {
    choices.forEach((button) => {
      const selected = button.dataset['themeChoice'] === choice;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-checked', String(selected));
    });
  });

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
