export type Listener<S> = (state: S) => void;

/** Minimal observable state holder shared by every presenter (UI-toolkit agnostic). */
export abstract class StatefulPresenter<S> {
  private readonly listeners = new Set<Listener<S>>();

  protected constructor(private state: S) {}

  getState(): S {
    return this.state;
  }

  subscribe(listener: Listener<S>): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  protected update(patch: Partial<S>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener(this.state));
  }
}
