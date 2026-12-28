import type { Explanation, LogicStep } from './types';
import type { WorkerRequest, WorkerResponse } from './worker';

/** Runs the slow parts of puzzle logic away from the page, so it never freezes. */

interface Waiting {
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
}

let worker: Worker | undefined;
let lastId = 0;
const waiting = new Map<number, Waiting>();

function start(): Worker {
  const created = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  created.addEventListener('message', ({ data }: MessageEvent<WorkerResponse>) => {
    const request = waiting.get(data.id);
    waiting.delete(data.id);
    if ('error' in data) request?.reject(new Error(data.error));
    else request?.resolve(data.result);
  });
  created.addEventListener('error', (event) => {
    // The worker itself failed, so nothing it was asked for will arrive. Start afresh.
    created.terminate();
    worker = undefined;
    for (const { reject } of waiting.values()) reject(new Error(event.message || 'Worker failed'));
    waiting.clear();
  });
  return created;
}

type Unsent<Request> = Request extends unknown ? Omit<Request, 'id'> : never;

function ask(request: Unsent<WorkerRequest>): Promise<unknown> {
  worker ??= start();
  const id = ++lastId;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker!.postMessage({ ...request, id });
  });
}

export function generate(puzzleId: string, variantId: string, seed: string): Promise<unknown> {
  return ask({ type: 'generate', puzzleId, variantId, seed });
}

export function explain(puzzleId: string, puzzle: unknown): Promise<Explanation<LogicStep>> {
  return ask({ type: 'explain', puzzleId, puzzle }) as Promise<Explanation<LogicStep>>;
}
