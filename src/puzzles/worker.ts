import { findExplainedLogic, findLogic } from './logic';

export type WorkerRequest =
  | { id: number; type: 'generate'; puzzleId: string; variantId: string; seed: string }
  | { id: number; type: 'explain' | 'score'; puzzleId: string; puzzle: unknown }
  | { id: number; type: 'hint'; puzzleId: string; puzzle: unknown; state: unknown };

export type WorkerResponse = { id: number; result: unknown } | { id: number; error: string };

function handle(request: WorkerRequest): unknown {
  switch (request.type) {
    case 'generate':
      return findLogic(request.puzzleId).generate(request.variantId, request.seed);
    case 'explain':
      return findExplainedLogic(request.puzzleId).explain(request.puzzle);
    case 'hint':
      return findExplainedLogic(request.puzzleId).findHint(request.puzzle, request.state);
    case 'score':
      return findExplainedLogic(request.puzzleId).score!(request.puzzle);
  }
}

addEventListener('message', ({ data }: MessageEvent<WorkerRequest>) => {
  let response: WorkerResponse;
  try {
    response = { id: data.id, result: handle(data) };
  } catch (error) {
    response = { id: data.id, error: String(error) };
  }
  postMessage(response);
});
