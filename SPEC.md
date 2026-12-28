# Puzzle app: specification

A personal, ad-free puzzle app with several logic puzzles behind one consistent, well-made interface. All puzzles are computer generated.

Launch puzzles: **Parks** (also called Queens), **Bridges** (also called Atoms or Hashi) and **Nonograms**. More will be added later.

## 1. Core rules

1. Every puzzle has exactly one solution.
2. Every puzzle can be solved by logic alone, using the techniques in this spec. The player never has to guess.
3. No ads, accounts, tracking or network requests during play.
4. The app works fully offline after the first load.
5. Adding a puzzle type must not require changes to existing puzzle types.

## 2. Platform and stack

- Installable web app (PWA), used mainly from an iPhone Home Screen and also in desktop browsers.
- TypeScript in strict mode, built with Vite. Vitest for unit tests, Playwright for a few end-to-end tests.
- Boards drawn in SVG.
- Puzzle generation runs in a Web Worker so the interface never freezes.
- Saves in IndexedDB. No backend.
- Static hosting over HTTPS. Use relative asset paths so it works from a subfolder, such as on GitHub Pages.
- Keep runtime dependencies few, and justify each one.

### iPhone details

- Use Pointer Events, and set `touch-action: none` on the board so drags don't scroll the page.
- Respect safe-area insets (notch and home indicator).
- Prevent text selection and double-tap zoom on the board.
- Keep drag targets away from the left screen edge, where swiping can navigate back.
- Do not rely on vibration, which may not be available.
- Pause the timer and save when the app goes into the background.

## 3. Architecture

Each puzzle is a self-contained module registered in one list. Its logic (generating, solving, applying moves, finding mistakes) implements `PuzzleLogic` in `src/puzzles/types.ts` and runs in a Web Worker. Its board component handles drawing and input only.

The shared shell owns navigation, undo/redo, saving, timer, settings, hint display, the completion screen and theming. Puzzle logic has no dependency on the DOM.

**Two solvers per puzzle:**

- A fast exhaustive solver, which stops at two solutions and is used only to prove uniqueness.
- A logical solver, which applies human techniques in order from easiest to hardest. It grades difficulty and powers hints.

A generated puzzle is accepted only if it has one solution, the logical solver finishes it, and its grade matches the requested difficulty.

**Seeds:** generation uses a seeded random number generator, never `Math.random()`. The same seed, options and `generatorVersion` must give the same puzzle. Saves store the full puzzle as well as the seed, so generator changes never break a game in progress.

**Attempts:** a generator retries with seeds derived from the original and counts attempts instead of timing them, so the result doesn't depend on the device. Never quietly return an easier puzzle.

**Queue:** generate on demand in the worker. Parks with K=1 takes well under a second (see section 4), so it needs no queue or offline batches. Add a queue only for a puzzle type that measures slow on the iPhone.

## 4. Parks

### Rules

An N×N grid is divided into N connected coloured regions. With K pieces per group:

- Every row, column and region contains exactly K pieces.
- No two pieces touch, including diagonally.

K is a parameter throughout the code. **Do not hard-code one piece per group.**

### Variants

| Difficulty | Pieces (K) | Starting sizes |
|---|---|---|
| Easy | 1 | 6×6, 7×7 |
| Medium | 1 | 7×7, 8×8 |
| Hard | 1 or 2 | 9×9, 10×10 (K=1); 9×9, 10×10 (K=2) |
| Expert | 2 | 10×10, 11×11 |

- Hard defaults to K=2, and the player can choose K=1.
- Always show the rule on screen, for example "2 per row, column and region".
- K=2 is not possible on small grids, so offer only the sizes listed.
- Sizes are starting points. Tune them once generator speed and grading are measured.

### Input

- Tap cycles empty → ✕ → piece → empty.
- Dragging from an empty cell marks ✕s. Dragging from a ✕ clears ✕s. Dragging never changes a piece.
- Optional auto-✕ (off by default). Placing a piece marks its neighbours. Rows, columns and regions are marked only once they contain all K pieces.
- Removing a piece also removes the ✕s it added automatically, unless another piece still justifies them. Never remove ✕s the player placed.

### Display

- Regions differ by colour and by thick borders, so colour is never the only cue.
- The palette needs up to 11 distinguishable colours in both light and dark mode.

### Generation

1. Place K×N pieces that satisfy the row, column and no-touching rules.
2. Seed the regions. For K=1, each piece starts a region. For K=2, group nearby pieces into pairs and join each pair with a connected path that avoids other pieces and paths. Retry if the pairing fails.
3. Grow regions at random until the grid is full, keeping each one connected and holding exactly K pieces. Vary the region sizes.
4. While there is another solution, take a cell holding one of its pieces but none of the intended ones, and move it to a neighbouring region, keeping regions connected. That rules the other solution out. Restart after a set number of moves.
5. Grade with the logical solver, and restart unless the grade is the one requested.

A region with no cells beyond its K pieces gives them away. Easy allows one of these, other difficulties none.

Time per puzzle for K=1, from 200 puzzles each in Node on a desktop computer (not yet measured on an iPhone):

| Variant | Median | 95% | Worst |
|---|---|---|---|
| Easy 6×6, 7×7 | under 1 ms | 5 ms | 18 ms |
| Medium 7×7, 8×8 | 4–6 ms | 26 ms | 43 ms |
| Hard 9×9 | 35 ms | 143 ms | 332 ms |
| Hard 10×10 | 54 ms | 269 ms | 396 ms |

### Techniques, easiest first

1. **Neighbours:** rule out cells touching a piece.
2. **Complete:** rule out the rest of a group that has all its pieces.
3. **Fill:** a group whose remaining cells equal its remaining pieces is filled.
4. **Confinement:** if one group's remaining cells all lie in another, and both need the same number of pieces, rule out the rest of the other. This covers a region within a line and a line within a region.
5. **Blocking:** rule out a cell that would leave some group unable to fit its remaining pieces. This includes K=2 limits on small shapes, such as a 2×2 block holding at most one piece.
6. **Sets:** the same as confinement for several groups at once, such as two regions confined to two rows.
7. **Short contradiction:** a placement that breaks a rule within a few basic steps. Expert only, not built yet.

### Grades for K=1

- **Easy:** needs confinement, or blocking on groups of up to four open cells.
- **Medium:** needs blocking on larger groups, or one or two sets that are only pairs.
- **Hard:** needs at least three sets, or a set of three or more groups.

Puzzles that need only techniques 1 to 3 are rejected as too simple. The limits come from what random boards of each size turned out to need. Adjust them after playing, and set the K=2 grades in the same way.

## 5. Bridges

### Rules

- Islands show a number from 1 to 8, which is the number of bridge ends that must meet there.
- Bridges run straight, horizontally or vertically, between two islands with no island in between.
- At most two bridges join any pair of islands.
- Bridges cannot cross.
- All islands must form one connected network.

### Variants

Start with 7×7 (Easy), 8×8 (Medium), 9×9 (Hard) and 10×10 (Expert). Difficulty depends on techniques and island density as well as size.

### Input

- Drag from an island towards a neighbour to add a bridge. This is the main input.
- Tap a bridge, or the gap between two connectable islands, to cycle none → single → double → none.
- Touch areas are larger than the drawn shapes. If a tap is ambiguous, use the nearest valid gap.
- Highlight possible neighbours while dragging. Blocked moves show briefly why they are blocked.
- Islands show three states: unfinished, complete and over the limit. Use more than colour to tell them apart.
- When every number is satisfied but the network is split, say so.

### Generation

1. Start with one island. Repeatedly pick an island, direction and length, then add a new island joined by one or two bridges, without crossing anything or placing islands in adjacent cells.
2. Add some extra bridges between existing islands to form loops.
3. Set each number from its bridges. Reject sparse or lopsided boards.
4. Check uniqueness, including the connected-network rule, then grade.

### Techniques, easiest first

1. An island whose number needs every available bridge.
2. An island that must have at least one bridge in a given direction.
3. Rule out directions blocked by crossings or by completed islands.
4. Avoid closing off a separate group, for example by joining two 1s.
5. The same isolation reasoning across larger groups.
6. Short contradiction. Expert only.

## 6. Nonograms

### Rules

Clues list the lengths of filled runs in each row and column, in order, with at least one gap between runs.

### Variants

Start with 5×5 (Easy), 10×10 (Medium and Hard) and 15×15 (Expert). Patterns are **abstract** at launch. Keep the pattern source replaceable, so a picture library can be added later.

### Input

- A fill/✕ toggle sits within thumb reach. Tap or drag to paint.
- The first cell of a drag decides whether the stroke paints or erases. A stroke never overwrites cells of the opposite kind.
- Lock each stroke to the row or column it starts moving along.
- Show a run-length counter while dragging.
- Grey out clues that are certainly satisfied by the player's marks.
- Optional auto-✕ for completed lines (off by default).
- At 15×15, support pinch zoom and two-finger pan, with clues staying visible. One finger always paints.

### Generation

1. Generate a pattern from random noise with smoothing, often using mirror or rotational symmetry, so it looks deliberate.
2. Reject patterns that are too full, too empty, noisy or have many blank lines.
3. Accept only if solving one line at a time finishes the puzzle. This also proves the solution is unique.
4. Grade by the number of solving passes, how many lines are useful at each point, and how much overlap reasoning is needed.

## 7. Shared interface

### Screens

- **Home:** one large tile per puzzle, each with Continue (if a game is saved) and New.
- **New game:** size, difficulty and variant. Remembers the last choice.
- **Play:** board in the middle, controls at the bottom within thumb reach, minimal header.
- **Complete:** a short, calm finish with time, hints used and Next puzzle.
- **Settings:** theme, auto-✕ per puzzle, timer, backup.
- **How to play:** a short illustrated page per puzzle.

### Behaviour

- Unlimited undo and redo. One drag counts as one step.
- Save after every move. Reopening the app returns to the exact position.
- One game in progress per puzzle type. Confirm before replacing it.
- **Check** marks mistakes on request. Mistakes are never flagged automatically.
- **Hints** come in two stages: first highlight where to look and name the technique, then explain and offer to apply the step. If the board contains a mistake, point that out first.
- Timer hidden by default. Restart asks for confirmation.

### Look and accessibility

- Clean, quiet and consistent across puzzles. The board is the focus.
- Light and dark themes, following the system setting by default.
- Buttons are at least 44×44 points. Board cells may be smaller where the grid requires it.
- Text meets WCAG AA contrast. Respect the reduced-motion setting.
- Basic mouse and keyboard support on desktop.

### Data

- Request persistent storage where supported, but assume the browser could still clear it.
- Export and import saves, settings and statistics as a JSON file.
- Version the save format and migrate old saves.

## 8. Testing

- For every puzzle type and variant, generate at least 200 puzzles. Check that each has one solution, is solved logically, and matches the requested grade. Run a smaller set on every change and the full set on demand.
- Compare the fast solver with a simple brute-force solver on small boards.
- Every hint must agree with the unique solution.
- The same seed, options and version give the same puzzle.
- Undoing every move returns to the initial state.
- Saving and loading gives back an identical game.
- Benchmark generation. Initial target: a typical wait under 2 seconds on a recent iPhone when the queue is empty.

## 9. Build order

Finish and check each stage on a real iPhone before starting the next.

1. **Foundation:** project setup, app shell, theming, offline install, deployment.
2. **Parks, K=1:** generator, both solvers, board, undo, saving and Check.
3. **Parks, K=2:** paired regions, extra techniques and grading. Tune sizes.
4. **Hints:** the shared two-stage system, using Parks.
5. **Bridges:** refine the module interface where Parks assumptions leaked in.
6. **Nonograms:** 5×5 and 10×10 first, then zoom and 15×15.
7. **Polish:** statistics, backup, how-to-play pages, accessibility pass.

## 10. Not in the first version

Daily puzzles, sharing by seed, picture nonograms, other puzzle types, cloud sync, accounts, and App Store release. Avoid choices that would make these hard to add.
