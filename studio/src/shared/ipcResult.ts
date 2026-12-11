/**
 * Errors thrown in an Electron IPC handler reach the renderer as
 * "Error invoking remote method '…': Error: …". Handlers return this instead,
 * so the user sees the original message.
 */
export type IpcResult<T> = { ok: true; value: T } | { ok: false; error: string };

export async function toIpcResult<T>(task: () => Promise<T>): Promise<IpcResult<T>> {
  try {
    return { ok: true, value: await task() };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export function unwrapIpcResult<T>(result: IpcResult<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
