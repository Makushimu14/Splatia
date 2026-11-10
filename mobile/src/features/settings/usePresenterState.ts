import { useEffect, useState } from 'react';
import type { SettingsPresenter, SettingsState } from '@splatia/core';

/** Subscribes a component to the presenter's state. */
export function usePresenterState(presenter: SettingsPresenter): SettingsState {
  const [state, setState] = useState<SettingsState>(presenter.getState());
  useEffect(() => presenter.subscribe(setState), [presenter]);
  return state;
}
