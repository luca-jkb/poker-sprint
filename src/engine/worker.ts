import { type Task, runTask } from './tasks'

/** Web Worker: rechnet Equity und Ranking abseits des UI-Threads. */
const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<{ id: number; task: Task }>) => void) | null
  postMessage: (msg: unknown) => void
}

ctx.onmessage = (e) => {
  const { id, task } = e.data
  try {
    ctx.postMessage({ id, result: runTask(task) })
  } catch (err) {
    ctx.postMessage({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
