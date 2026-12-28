import { findLogic } from './logic';

export type WorkerRequest =
  | { id: number; type: 'generate'; puzzleId: string; variantId: string; seed: string }
  | { id: number; type: 'solve'; puzzleId: string; puzzle: unknown };

export type WorkerResponse = { id: number; result: unknown } | { id: number; error: string };

function handle(request: WorkerRequest): unknown {
  const logic = findLogic(request.puzzleId);
  return request.type === 'generate'
    ? logic.generate(request.variantId, request.seed)
    : logic.solveLogically(request.puzzle);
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
