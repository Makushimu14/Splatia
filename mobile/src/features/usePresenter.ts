import { useEffect, useState } from 'react';
import type { StatefulPresenter } from '@splatia/core';

/** Subscribes a component to a presenter's state. */
export function usePresenter<S>(presenter: StatefulPresenter<S>): S {
  const [state, setState] = useState<S>(presenter.getState());
  useEffect(() => presenter.subscribe(setState), [presenter]);
  return state;
}
