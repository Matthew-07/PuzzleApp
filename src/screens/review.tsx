import { useEffect, useMemo, useState } from 'preact/hooks';
import { formatTime } from '../game/game';
import { loadGame } from '../game/store';
import type { AnyPuzzleModule } from '../puzzles/module';
import { goBack } from '../router';
import { openRecorder, type Recorder } from '../solves/recorder';
import { findAnswer, findLongestPause, stateBefore } from '../solves/review';
import { Choice } from '../ui/choice';
import { Screen } from '../ui/screen';

const distractions = [
  { value: 'no', label: 'No' },
  { value: 'some', label: 'A little' },
  { value: 'much', label: 'A lot' },
] as const;

/** Asks what the recording of the solved puzzle can't show. Everything is optional. */
export function Review({ module }: { module: AnyPuzzleModule }) {
  const { logic, Board } = module;
  const [recorder, setRecorder] = useState<Recorder | null>(null);
  const [, setAnswers] = useState(0);

  useEffect(() => {
    void loadGame(logic.id)
      .then((game) => game && openRecorder(game))
      .then((opened) => (opened ? setRecorder(opened) : goBack()));
  }, [logic]);

  const longest = useMemo(() => {
    const pause = recorder && findLongestPause(logic, recorder.solve.events);
    if (!pause) return null;
    return {
      ...pause,
      before: stateBefore(logic, recorder.solve, pause.first),
      after: stateBefore(logic, recorder.solve, pause.last + 1),
    };
  }, [recorder]);

  if (!recorder) return <Screen title="Your solve" back children={null} />;

  const { solve } = recorder;
  const answer = (action: Parameters<Recorder['add']>[0]) => {
    recorder.add(action);
    setAnswers((count) => count + 1);
  };

  return (
    <Screen
      title="Your solve"
      back
      footer={
        <button class="button button-primary button-wide" onClick={goBack}>
          Done
        </button>
      }
    >
      <Choice
        legend="Were you distracted?"
        name="distracted"
        options={distractions}
        value={findAnswer(solve.events, 'distracted') ?? null}
        onChange={(value) => answer({ type: 'answer', question: 'distracted', answer: value })}
      />
      {longest && (
        <>
          <p>
            Your longest pause was {formatTime(longest.duration)}. Then you made the blue marks.
          </p>
          <Board
            puzzle={solve.puzzle}
            state={longest.after}
            since={longest.before}
            mistakes={[]}
            autoCross={false}
            locked
            onMove={() => {}}
          />
          <label class="field">
            What did you spot?
            <textarea
              rows={2}
              placeholder="Three regions fill columns 7 to 9"
              defaultValue={findAnswer(solve.events, 'spotted') ?? ''}
              onChange={(event) =>
                answer({
                  type: 'answer',
                  question: 'spotted',
                  answer: event.currentTarget.value,
                  event: longest.first,
                })
              }
            />
          </label>
        </>
      )}
      <label class="field">
        Anything else?
        <textarea
          rows={2}
          defaultValue={findAnswer(solve.events, 'note') ?? ''}
          onChange={(event) =>
            answer({ type: 'answer', question: 'note', answer: event.currentTarget.value })
          }
        />
      </label>
    </Screen>
  );
}
