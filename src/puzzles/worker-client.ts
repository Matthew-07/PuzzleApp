import type { Explanation, LogicStep } from './types';
import type { WorkerRequest, WorkerResponse } from './worker';

/** Runs the slow parts of puzzle logic away from the page, so it never freezes. */

interface Waiting {
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
}

type Unsent<Request> = Request extends unknown ? Omit<Request, 'id'> : never;

/** A worker that starts when first asked something, and answers in order. */
function createClient() {
  let worker: Worker | undefined;
  let lastId = 0;
  const waiting = new Map<number, Waiting>();

  /** Ends the worker. Nothing it was still asked for will arrive. */
  function stop(reason: string): void {
    worker?.terminate();
    worker = undefined;
    for (const { reject } of waiting.values()) reject(new Error(reason));
    waiting.clear();
  }

  function start(): Worker {
    const created = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    created.addEventListener('message', ({ data }: MessageEvent<WorkerResponse>) => {
      const request = waiting.get(data.id);
      waiting.delete(data.id);
      if ('error' in data) request?.reject(new Error(data.error));
      else request?.resolve(data.result);
    });
    created.addEventListener('error', (event) => stop(event.message || 'Worker failed'));
    return created;
  }

  function ask(request: Unsent<WorkerRequest>): Promise<unknown> {
    worker ??= start();
    const id = ++lastId;
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker!.postMessage({ ...request, id });
    });
  }

  return { ask, stop };
}

const main = createClient();
/** Scoring can take seconds, which nothing else should have to wait for. */
const scoring = createClient();

export function generate(puzzleId: string, variantId: string, seed: string): Promise<unknown> {
  return main.ask({ type: 'generate', puzzleId, variantId, seed });
}

export function explain(puzzleId: string, puzzle: unknown): Promise<Explanation<LogicStep>> {
  return main.ask({ type: 'explain', puzzleId, puzzle }) as Promise<Explanation<LogicStep>>;
}

export function findHint(
  puzzleId: string,
  puzzle: unknown,
  state: unknown,
): Promise<LogicStep | null> {
  return main.ask({ type: 'hint', puzzleId, puzzle, state }) as Promise<LogicStep | null>;
}

export function score(puzzleId: string, puzzle: unknown): Promise<number> {
  return scoring.ask({ type: 'score', puzzleId, puzzle }) as Promise<number>;
}

/** For when nobody is waiting for the score any more. */
export function stopScoring(): void {
  scoring.stop('No longer needed');
}
