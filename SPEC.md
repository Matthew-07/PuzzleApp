# Puzzle app: specification

A personal, ad-free puzzle app with several logic puzzles behind one consistent, well-made interface. All puzzles are computer generated.

Launch puzzles: **Parks** (also called Star Battle or Queens), **Bridges** (also called Hashi or Atoms), **Nonograms** and **Islands** (also called Shimaguni). Added since, still without difficulty levels except for Sudoku: **Sudoku**, **Killer Sudoku**, **Skyscrapers**, **Calcudoku**, **Slitherlink**, **Galaxies**, **LITS** and **Light Up**. Other names are in their sections.

## 1. Core rules

1. Every puzzle has exactly one solution.
2. Every puzzle can be solved by logic alone, using the techniques in this spec. The player never has to guess.
3. No ads, accounts, tracking or network requests during play. Recording solves is off until the player turns it on, and recordings are only sent when the player asks.
4. The app works fully offline after the first load.
5. Adding a puzzle type must not require changes to existing puzzle types.

## 2. Platform and stack

- Installable web app (PWA), used mainly from an iPhone Home Screen and also in desktop browsers.
- TypeScript in strict mode, built with Vite. Vitest for unit tests, Playwright for a few end-to-end tests.
- Boards drawn in SVG.
- Puzzle generation runs in a Web Worker so the interface never freezes.
- Saves in IndexedDB. No backend. Recorded solves can be sent to a program on the player's own computer.
- Static hosting over HTTPS. Use relative asset paths so it works from a subfolder, such as on GitHub Pages.
- Keep runtime dependencies few, and justify each one.

### iPhone details

- Use Pointer Events, and set `touch-action: none` on the board so drags don't scroll the page.
- Respect safe-area insets (notch and home indicator).
- Prevent text selection and double-tap zoom on the board.
- Keep drag targets away from the left screen edge, where swiping can navigate back.
- Do not rely on vibration, which may not be available.
- Pause the timer and save when the app goes into the background.
- Once a puzzle is solved, the whole board stays in view. The rule and the line below the board go away, to make room for what there is to press.

## 3. Architecture

Each puzzle is a self-contained module registered in one list. Its logic (generating, solving, applying moves, finding mistakes) implements `PuzzleLogic` in `src/puzzles/types.ts` and runs in a Web Worker. Its board component handles drawing and input only. A puzzle can offer one extra tool for its board, such as outlining for Parks, which the shell gives a button, and a panel below the board for what is selected on it.

The shared shell owns navigation, undo/redo, saving, timer, settings, hint display, the completion screen and theming. Puzzle logic has no dependency on the DOM.

**Two solvers per puzzle:**

- A fast exhaustive solver, which stops at two solutions and is used only to prove uniqueness.
- A logical solver, which applies human techniques in order from easiest to hardest. It grades difficulty and powers hints.

A generated puzzle is accepted only if it has one solution, the logical solver finishes it, and its difficulty is the one requested.

A puzzle can start without difficulty levels, prepared lists and solving steps (`ExplainedLogic` and `StepsModule`). The screens then leave those out. It must still have one solution that needs no guessing.

**Seeds:** generation uses a seeded random number generator, never `Math.random()`. The same seed, options and `generatorVersion` must give the same puzzle. Saves store the full puzzle as well as the seed, so generator changes never break a game in progress. Variants can have a version of their own (`variantVersions`), so that changing one level leaves the seeds of the others alone.

**Format:** seeds are short, like `k7f-4xp`, and leave out characters that are easily mixed up, because they get copied by hand to report a puzzle. Any other text works as a seed too. The board's ID, the seed and the generator version are in small print below every board, for example `8x8 · k7f-4xp · v1`. A tap copies that line, and New game takes it, or only the seed. For puzzles with prepared lists a seed has to be listed, and decides the level. Otherwise a typing error would give an ungraded puzzle.

**Attempts:** a generator that grades while the player waits retries with seeds derived from the original, and counts attempts instead of timing them, so the result doesn't depend on the device. Never quietly return an easier puzzle.

**Prepared puzzles:** if telling how hard a puzzle is takes too long to do on the phone, seeds are found beforehand and listed with their scores. `src/puzzles/prepared.ts` loads the list, and the worker makes the board from its seed at once. The app remembers which seeds were started and picks another at random. After the last one it starts again.

## 4. Parks

### Rules

An N×N grid is divided into N connected coloured regions. With K pieces per group:

- Every row, column and region contains exactly K pieces.
- No two pieces touch, including diagonally.

K is a parameter throughout the code. **Do not hard-code one piece per group.**

### Variants

| Level | Score | One each (K=1) | Two each (K=2) |
|---|---|---|---|
| Easy | 1 to 2 | 6×6, 7×7 | |
| Medium | 2 to 3 | 7×7, 8×8 | 9×9 |
| Hard | 3 to 4 | 9×9, 10×10 | 9×9, 10×10 |
| Expert | 4 to 5.5 | 9×9, 10×10 | 9×9, 10×10 |
| Extreme | from 5.5 | | 10×10 |

- Levels go by the difficulty score (see below) and mean the same for every board. They were chosen to roughly match how hard puzzles from 1 to 5 felt in recorded solves.
- Always show the rule on screen, for example "2 per row, column and region".
- With K=2 the smallest board is 9×9. Up to 7×7 the pieces don't fit, and on 8×8 only in 2 ways, so every puzzle would have nearly the same solution. On 9×9 there are 664 ways and on 10×10 there are 146,510.
- Easy is left out for K=2, because so few puzzles are: of 101 solvable 9×9 boards 4 scored below 2, the lowest 1.8.

### Input

- Tap cycles empty → ✕ → piece → empty.
- Dragging from an empty cell marks ✕s. Dragging from a ✕ clears ✕s. Dragging never changes a piece.
- Optional auto-✕ (off by default). Placing a piece marks its neighbours. Rows, columns and regions are marked only once they contain all K pieces.
- Removing a piece also removes the ✕s it added automatically, unless another piece still justifies them. Never remove ✕s the player placed.
- Automatic ✕s are slightly smaller than the player's, but aren't fainter, as they mean the same. They can't be changed by a tap or drag. Where one would be, a tap on the player's own ✕ only takes that away.

**Outlines** are notes that exactly one of some cells has a piece. They matter most for K=2, such as for splitting a region in two. A button turns outlining on and off, as drags already draw ✕s.

- A drag over empty cells makes an outline. A tap then adds a cell or takes it out, and the cells don't have to touch. A tap on another outline selects that one instead.
- While outlining, the eraser removes the selected outline.
- A cell that gets a ✕ leaves its outline, and comes back without it. An outline disappears once one of its cells has a piece.
- Check also points out outlines that don't hold exactly one piece.
- The app never draws conclusions from outlines, and doesn't outline the rest of a region by itself. That was tried and made the board too busy.
- An outline is a move like any other, so it can be undone and is saved and recorded.

### Display

- On the board a ✕ is a small flower in a pale tone of its park, so that the trees stand out. Cells with a tree or flower have blades of grass and are slightly darker, and open ones stay plain, so that it is easy to see what is left. Steps show ✕s as crosses, and so does any ✕ that is pointed out, such as a mistake.
- Pieces are drawn as trees, and are called that in the app. Mistakes are red with a dark edge.
- Regions differ by colour and by thick borders, so colour is never the only cue.
- Outlines are dashed, a little inside the edges of their cells, and further in where they share cells. Each has one of six colours, whichever is used least. Only the selected one shows dotted lines between separate parts, as those are distracting. Wrong ones get a solid line.
- The palette needs up to 11 distinguishable colours in both light and dark mode.

### Generation

1. Place K×N pieces that satisfy the row, column and no-touching rules.
2. Grow a connected patch from each piece at random until the grid is full, varying the sizes.
3. Join neighbouring patches in groups of K to make the regions. Retry if they can't be grouped.
4. While there is another solution, take a cell holding one of its pieces but none of the intended ones, and move it to a neighbouring region, keeping regions connected. That rules the other solution out. Restart after a set number of moves.
5. Solve it with the logical solver, score it, and put it on the list of the level it belongs to.

`npm run levels` does this for random seeds until every variant has 200 puzzles, and saves them in `src/puzzles/parks/prepared.json`. A quick score of the easiest route alone first skips boards that can't be for a level that still needs puzzles. The seed only decides the board, not the level, so the lists have to be made again with `npm run levels -- 200 new` whenever the scores, the levels or the way boards are made change. Tests check a few of each.

A region as small as possible (one cell for K=1, a straight line of three for K=2) gives its pieces away. Only 6×6 boards may have one.

Region numbers decide their colours, so they are shuffled. Otherwise the colours would follow the order of the pieces and give the solution away.

Time per puzzle for the graded variants below, from 200 puzzles each in Node on a desktop computer. A board from the lists needs a single attempt, so it takes a few milliseconds.

| Variant | Median | 95% | Worst |
|---|---|---|---|
| Easy, K=1 | 1 ms | 8 ms | 37 ms |
| Medium, K=1 | 6–11 ms | 57 ms | 190 ms |
| Hard 9×9, K=1 | 44 ms | 211 ms | 650 ms |
| Hard 10×10, K=1 | 68 ms | 289 ms | 597 ms |
| Medium 9×9, K=2 | 25 ms | 134 ms | 273 ms |
| Hard 9×9, K=2 | 36 ms | 184 ms | 332 ms |
| Hard 10×10, K=2 | 100 ms | 379 ms | 1.2 s |
| Expert 10×10, K=2 | 272 ms | 782 ms | 1.2 s |

### Techniques, easiest first

1. **Neighbours:** rule out cells touching a piece.
2. **Complete:** rule out the rest of a group that has all its pieces.
3. **Fill:** a group whose remaining cells equal its remaining pieces is filled.
4. **Confinement:** if one group's remaining cells all lie in another, and both need the same number of pieces, rule out the rest of the other.
5. **Squeeze:** a cell that a group can't do without holds a piece. For K=2, this is when the group's other cells fit in a 2×2 square.
6. **Blocking:** rule out a cell that would leave some group without room for its remaining pieces. It is easiest when every open cell of the group is ruled out, harder when some stay open but are too close together, and hardest when it relies on another group being partly filled. The last two only happen for K=2. The number of cells involved doesn't matter.
7. **Counting:** choose some rows or columns and count the pieces they still need. Each region must have at least a certain number there, if the rest of it has no room, and can have at most a certain number. If the least that all regions must have adds up to the total, each has exactly its least. If the most they can have adds up to the total, each has exactly its most. Otherwise the total can still narrow the range for one region. The same works for lines inside regions, and for rows inside columns.
8. **Squares:** if the open cells of two neighbouring rows or columns split into as many 2×2 squares as the lines need pieces, each square has exactly one.
9. **Linked:** a count that settles no cell by itself, such as "exactly one of this region's pieces is in these columns", followed by blocking or by more counts that build on it.
10. **What if:** try a piece and follow the pieces it forces until some group has no room.

"Room" always means a way to place the remaining pieces without any touching and without giving any row, column or region too many.

Counting with pairs of groups comes before squares, and larger counts after. Simple what-ifs (effort up to 2) come before linked steps, and the rest after. The full order is in `levels` in `logic.ts`.

Each step records its **effort**, how much there is to take in compared with others of the same technique. The solver uses it to take easy steps first. Deductions never undo each other, so every order of steps ends in the same position.

**Effort of a what-if:** one for each forced piece, or a half if its group already had only two ways left, plus 0 to 4 for how unnatural the idea is. An idea is more natural if:

- the cell is one of few possibilities for some group, or it leaves an already tight group with only one;
- pieces follow whether the cell turns out to hold a piece or to be empty, so that trying it is bound to pay off.

**Limits of a what-if:** unlike a backtracking search, it can't solve every board.

- It makes one assumption at a time, never one inside another.
- It follows forced pieces only (neighbours, complete, fill and squeeze), not blocking, confinement or counting.
- It follows at most three rounds of them.
- It learns only from contradictions.

On a sample of stuck K=2 boards, only the second limit mattered: also allowing blocking and confinement solved all of them.

**Explaining a solution:** `explain` in the logic module gives two routes, both without redundant steps.

- **Easiest:** always takes the step with the lowest difficulty (see the score below). No other route gets by with easier steps.
- **Shortest:** always takes the step that settles the most cells for its difficulty, counting everything that follows without thought. No step is more than 0.5 harder than the easiest route needs, and steps that combine groups are only used when looking at one group gives nothing. For showing to a person, and later for hints. It isn't always the shortest possible.

To drop redundant steps, go backwards and leave each one out if the later ones still hold, without getting harder, and still solve the puzzle.

Share of random boards with one solution that these techniques finish, and what the finished ones need:

| Board | Finished | Counting | Squares | Linked | What if |
|---|---|---|---|---|---|
| 10×10, K=1 | 100% | 56% | 2% | none | 5% |
| 9×9, K=2 | 90% | 72% | 56% | 27% | 37% |
| 10×10, K=2 | 88% | 90% | 57% | 44% | 52% |

Every cell is tried, and the what-if with the least effort is used first.

### Grades (temporary)

Before there were levels, puzzles were graded by the techniques they need. The test puzzles still are, because recorded solves refer to them. They can go together, see `graded.ts`.

| Difficulty | K=1 needs | K=2 needs |
|---|---|---|
| Easy | Confinement or blocking | |
| Medium | Counting once or twice with pairs of groups | Blocking |
| Hard | Counting three times or more, or with three or more groups, or squares | Counting or squares |
| Expert | A what-if (not offered) | A linked step or a what-if |

### Difficulty score

How hard a puzzle is to carry out for someone who knows every technique. Tuned for K=1 first. All the numbers are first guesses, to be tuned by playing, and are together at the top of `score.ts`.

1. **Each step has a difficulty in points,** from its technique plus whatever makes that one harder to see. For example, a region that lies in one row or column is 1. Blocking is 1, plus 0.25 if some cells don't touch but only share a row or column, 0.4 if that takes a row for some and a column for others, or 0.5 if they only share a region, plus 0.25 if a region is only blocked because some of its cells are crossed out, plus 0.5 if it leaves cells too close together, or 1.5 if other groups' limits matter too: because the imagined piece takes up room in one, or because one is partly filled, plus 1.5 if the group is a row or column. That last one comes from recorded solves, in which these took by far the longest to find of the simple steps. A row or column inside one region is 1.25.
   Counting whole groups depends on what there is to check by eye. The easiest way to find one is to go through the lines from an edge of the board until there have been as many regions as lines.
   - **Counting regions:** the lines contain only as many regions as they need. Starts at 1.25.
   - **Regions in lines:** the regions fit in as many lines as they need, but others can be there too. Starts at 1.75.

   Both add 0.2 for each line beyond two. Counting regions also adds 0.15 each time a region starts or stops from one line to the next, up to 1 for how much the borders shift between lines (the share of cells that differ), and 0.1 each time a region comes back within a line. Regions in lines are seen as one block instead, so what matters is how much it stands out: 0.1 for each row (or column) across the lines with open cells both inside and outside the block, and 0.3 each time the regions don't touch. For both, lines away from the edge add 0.4, and each interruption another 0.6. Interruptions by finished lines only add 0.1.

   Whatever only holds because of crosses adds 0.25 for each region that would otherwise be in the way, up to 0.75. This goes for single lines too.

   For counting, everything there is to check adds less and less together, and never more than 2: a total of 0.5 counts as 0.44, 1 as 0.79 and 2 as 1.26. The position of the lines (away from the edge, or interrupted) always adds in full, because it decides whether the count can be found by going through the lines at all.

   A what-if is 3, plus 0.75 for each piece to imagine, or half that if its group had only two ways left. How unnatural the idea is adds up to 3, but nothing if it is one of only two options. So the simplest one is 3.4. In recorded solves, these forcing ideas came more naturally than others. One that forces nothing is the same as blocking, so it isn't counted.

   Rows against columns start at 2.5. Counting per piece (K=2) starts at 3.5 and adds 0.5 for each group beyond two.
2. **Other options make a step easier,** by at most 0.6. One that is just as easy takes off 0.3, and it counts half as much for every 0.5 it is harder. Options only count if they lead to different positions and give a piece or a deduction that wasn't there before.
   **So does a smaller area to search.** Halving the number of open cells counts as much as a quarter of an equally easy option, starting from 100 cells. It shares the limit of 0.6 with the options: what comes off is 0.6 × (1 − 2^−options × (open cells / 100)^¼). It goes by the number of cells and not the share of the board, so that sizes compare.
3. **The hardest steps decide the total.** From the easiest to the hardest, each step raises the total to at least its own points, and then 30% of the way to one point above that. The 30% halves each time the same kind of step is used again. So repetition can outrank a slightly harder step, but never one a point harder.

4. **A puzzle's points are the average over many routes.** `scoreRoutes` in `routes.ts` sends 32 imaginary players through the puzzle. At every position they split up over the available steps, and a step 0.5 harder is taken by half as many. Each position counts as difficult as its easiest step, and rules 1 to 3 give each player's route its total. Players who reach the same position in a different order go on together, which saves most of the work.

   One route alone made the score jump: a tiny change to one kind of step could move a hard step to a place with more or fewer other options. The split doesn't use chance, so a puzzle always gets the same result. With 256 players it changes by about 0.02 points. It takes under a second for most puzzles with K=1 and several for K=2, so it runs apart from everything else.

5. **The score is 4.5 × ln(points),** and at least 0. Nearly all puzzles with K=1 have between 1 and 3 points, while the hardest with K=2 have over 9. On this scale K=1 fills about 0 to 5 and K=2 goes on to about 10. There is no upper limit, and the order of puzzles stays the same. Typical scores are 1.4 for easy 7×7, 2.4 for medium 8×8, 3.1 for hard 9×9 and 7.7 for expert. Only a puzzle's own score uses this scale. Single steps and the easiest route are shown in points, because those add up.

Knowing a technique at all is left out of the score. Counting, for example, is easy to carry out but hard to think of. That may instead decide the order in which puzzle sets introduce techniques.

Fill always has a difficulty of 0. It takes slightly longer to spot in a row or column than in a region, but too little to affect the score.

**Test puzzles (temporary):** `npm run samples` looks through thousands of puzzles and lists some for each variant, score and kind of hardest step. A screen reached from the new game screen filters them, and can hide the scores for judging puzzles without knowing them. After changing the scores, `npm run samples -- 0` scores the same list again; a test fails if it is out of date. Remove `src/samples/` and `scripts/samples.ts` once the scores are settled.

Still to look into: for K=2, splitting a region into 2×2 squares that hold at most one piece each makes many steps easier to see. The solver finds the same deductions, but doesn't rate or explain them that way.

Puzzles that need less than the lowest grade are rejected as too simple.

## 5. Bridges

### Rules

- Islands show a number from 1 to 8, which is the number of bridge ends that must meet there.
- Bridges run straight, horizontally or vertically, between two islands with no island in between.
- At most two bridges join any pair of islands.
- Bridges cannot cross.
- All islands must form one connected network.

### Variants

7×7, 9×9 and 11×11, without difficulty levels for now. They have 13, 21 and 31 islands. Islands only ever touch at corners, so cells can be smaller than in other puzzles. At 11×11 they are 33 points wide, which leaves at least 66 between islands in line and 46 between diagonal ones. Smaller boards than 7×7 have hardly any choices, and larger ones need zooming.

### Input

- Drag from an island towards a neighbour to add a bridge. It doesn't have to reach the neighbour. Going back to where it started cancels it.
- Tap a bridge, or the gap between two islands, for the same: none → one → two → none. The second bridge is skipped if either island only needs one.
- Touch areas are larger than the drawn shapes. A tap goes to the nearest gap. Where two cross, one that has bridges comes first.
- While dragging, dots show where bridges could go, and the change is blue until the finger is lifted.
- Bridges can't cross. Trying to makes the one in the way thick and red for a moment.
- Islands show three states: unfinished, complete (faded, with a thin edge) and over the limit (red, with a thick edge).
- When every number is right but the islands aren't all connected, say so.
- Check marks links with more bridges than in the solution. Too few only means that it isn't finished.
- Keyboard: arrow keys and space, as on other boards. Space on an island picks it, and then the arrow keys build bridges from it.

### Generation

1. Start with one island. Repeatedly pick an island, direction and length, and add an island there with a bridge to it, without crossing anything or placing islands side by side. Of two such options, take the shorter one, as long bridges block others. Go on until 26% of the cells are islands.
2. Start again if an outer row or column has no island, or an area of 3×4 cells.
3. Where there is still room between two islands, add a bridge half of the time, which makes loops. Then double 45% of all bridges.
4. Solve it with the rules below. Start again if that doesn't finish, or if it does without the rule about connections. About 80% of boards can be finished by only counting, which would make that rule pointless.

It takes 7 milliseconds for 11×11 on a computer, and at most 79 in 1,000 puzzles.

### Solving

The solver keeps the least and the most bridges that each link can have, and narrows them down:

1. **Counting:** what an island's other links can hold decides what is left for each of them.
2. **Crossing:** a bridge rules out every link across it.
3. **Connecting:** a link can't have a number of bridges that cuts some islands off from the others, given what follows directly at the two islands it joins. For example, two 1s are never joined.

Everything it finds holds in every solution, so finishing also proves that there is only one, without guessing.

Later: solving steps, hints and difficulty. Useful signs are how many deductions depend on each other, how often the third rule is needed and how many islands it has to take in.

## 6. Nonograms

### Rules

Clues list the lengths of filled runs in each row and column, in order, with at least one gap between runs.

### Variants

8×8, 10×10 and 12×12, without difficulty levels for now. 5×5 turned out to be trivial (6×6 is hardly more work), and 15×15 takes long and barely fits on a phone, with cells of 19 points. It could come back as an occasional long puzzle. Patterns are **random** in the first version. Keep the pattern source replaceable, so a picture library can be added later.

### Input

- Taps go from empty to filled to ✕ and back to empty.
- A drag changes its first cell like a tap and then spreads that mark. So it fills from an empty cell, crosses out from a filled one and erases from a ✕. For a line of crosses, tap and then drag from the same cell.
- Drags draw only on empty cells, and erase only the kind of mark they started on. From an automatic ✕, they cross out others.
- Touching the same cell again within half a second continues the same step to undo.
- A ✕ button makes taps and drags on empty cells cross out first, and fill second. If recordings show that it is hardly used, it can go.
- This is shared by all puzzles with filled cells, see `src/puzzles/filling.ts` and `src/board/use-filling.ts`.
- Each stroke stays in the row or column it starts moving along. It can go both ways from where it started, and everything it passes stays painted.
- While dragging, the empty corner next to the clues shows how long the run is.
- Numbers are faded once the player is done with them, right or wrong: all of a line once its runs match, and before that those counted from either edge, as long as every cell up to there is known and each run has a ✕ behind it.
- Optional auto-✕ for lines that match their clues (off by default, the same setting as for Parks). They can't be painted over, not even by the stroke that makes them appear.
- At 12×12, two fingers zoom in up to three times and move the board. The clues stay in view, next to their lines. One finger always paints, and what it had started is dropped when a second one comes down. A solved board is shown whole.
- Thicker lines make counting easier. People see up to four things at a glance, so the lines are 4 apart on 8×8 and 12×12, and 5 on 10×10, where 4 doesn't fit.

### Generation

1. Fill each cell with a chance of 55%.
2. Accept only if solving one line at a time finishes the puzzle. This also proves the solution is unique. Otherwise try again. More than half of the grids will do at every size, so it takes a few milliseconds.

### Solving steps

- Every step looks at one row or column. Each cell that it settles has a reason, from easy to hard: only one way is left to fit the numbers; one number has only one place left; a number covers the cell whether it is pushed to one end or the other (overlap); no number gets there; the gap is too small; filling it would make a run too long; or it takes comparing all ways to fit the numbers. The last three are rare: about one in 45 random puzzles can't do without them.
- What takes one of the harder reasons is a step of its own if the same line also has something easy.
- The rest of a finished line counts as crossed out without a step, as the automatic crosses do.
- **Easiest:** one line at a time. Always the easiest kind of step, and of those the one that settles the most cells.
- **Shortest:** goes through the rows and the columns in turns, whichever gives more. Lines that don't need each other share a page.
- Steps that a route can do without are left out of both.
- For an overlap, bars show the numbers pushed to either end.
- There are no points or scores yet, so the steps page leaves those out and names the line instead.

Later:

- Smooth the noise, often with mirror or rotational symmetry, so patterns look deliberate. Reject those that are too full, too empty, noisy or have many blank lines.
- Grade by the number of solving passes, how many lines are useful at each point, and how much overlap reasoning is needed.

## 7. Islands

Nikoli publishes this puzzle as Shimaguni.

### Rules

- The grid is divided into areas. Each has one island: at least one filled cell, connected from edge to edge.
- A number is the size of its area's island. Not every area has one.
- Areas that share a border have islands of different sizes.
- Islands never touch across a border, except at corners. Without this rule only completely filled boards would have one solution, because any smaller island could be swapped for another of its size.

### Variants

8×8, 10×10 and 12×12, each medium, hard or expert. The levels go by the score below, with the same narrow range for every size and room between them:

| Level | Long waits to expect | Difficulty |
| --- | --- | --- |
| Medium | 0.19 to 0.4 | 2.0 to 2.6 |
| Hard | 0.6 to 1.1 | 2.9 to 3.4 |
| Expert | 1.5 to 2.8 | 3.6 to 4.1 |

Medium puzzles can also be solved by looking at one area at a time. Going only by what the solver needs, hard puzzles were anywhere from as easy as medium to as hard as expert.

6×6 was too easy to be interesting. Two fingers zoom in and move the board there, as in Nonograms, and leave the sizes open that were.

### Input

- Taps and drags work as in Nonograms, but without the ✕ button.
- The player can write down which sizes an area without a number can have. Holding a cell opens a row of numbers for its area below the board, up to its number of cells, and so does a tap while the button for sizes is on. Doing the same again closes it, as does playing on or touching anything that isn't a button. The buttons right below the board are hidden while it is open, so that they aren't pressed by accident. Several are shown small, in the corner where given sizes go. A single one counts as the area's number, so it fades and leads to automatic ✕ in the same way. **Check** points out areas whose sizes leave out the right one.
- While the sizes of an area are open, the areas around it are a purplish blue that stands out from the water, with an edge towards the rest of the board, and their known sizes are circled. They can wind far away, and so can their numbers. What the sizes rule out is left to the player, and the rest of the board doesn't change, as it may matter as well.
- An area without a number shows the size of its island once each of its cells is filled or crossed out, also automatically. Not if the island is in pieces, or if the player wrote down other sizes.
- A drag can go in any direction. One that fills stays in the area it started in, as islands never cross a border.
- A number is faded once its area has one island of that size, right or wrong.
- Optional auto-✕ next to islands in other areas, in areas that match their number, and on cells that crosses cut off from what is filled in their area. As elsewhere, they can't be painted over.
- The board is the sea. Cells that are crossed out, also automatically, are deeper water with waves, and open ones are paler. Here and there a boat or animal takes the place of the waves. Where is decided from the board, without the solution. Once the puzzle is solved, everything around the islands is deep water. Only a ✕ that is pointed out, such as a mistake, is drawn as a cross. Filled cells of an area that share an edge grow together into a green island with a sandy shore. The grid stays visible on top, so that cells can be counted. Mistakes are red squares on the island.
- Islands come to life as they grow (`src/puzzles/islands/ui/scenery/`). The grass has lighter and darker patches with irregular outlines. A single cell gets a hut, bushes or a rock. Larger islands get homes, ponds, fields and trees, and from 4 cells on one sight, such as a windmill or a telescope. Large ones, such as a castle or a golf course, come from 6 cells on and stay well away from the shore, so only where an island is wide enough.
  - Things are few, spread by chance with room around them, and not in line with the cells. Order comes from within them, as in a hamlet or an orchard.
  - What could stand on each area is decided from the board before anything is filled in, without the solution. An island shows the ideas it has room for. So the same island always looks the same, also after undo or reopening. While it grows, things stay where they are, except where a more important or larger one needs the room.
  - They appear after a moment, because cells are often filled on the way to a cross.
  - The corner for a number stays free, and mistakes and new marks are drawn on top.

### Generation

Random boards almost never have a single solution, so they are repaired instead of rejected.

1. Grow areas of 2 to 12 cells, 6.5 on average, and place an island in each. Not every division has islands that fit, so start again if none are found soon.
2. With all numbers shown, solve as far as possible by looking at one area at a time: which islands still fit the cells known so far, and what do they have in common? Cells across the border from an island stay empty, and sizes that neighbours are certain to have are ruled out.
3. While cells are left open, change one in or near them: its area, whether it is filled, or both. Keep the change if the board still follows the rules and no more cells are open than before.
4. Hide numbers in random order as long as the same solver still finishes, but at most half. On average about a third can go.

**Hard puzzles** are made in the same way, but with a solver that also compares two areas side by side when single ones don't lead on:

- **No room:** if a cell were filled, or empty, or an area had a certain size, the area beside it would have no island left that fits. So it isn't. Nothing is followed further than these two areas.
- **Shared sizes:** if two areas side by side can only have the same two sizes, no area beside them both can have either.

More than half of the numbers may be hidden.

**Aiming for a level:** most boards made like this are too easy, so a board is improved step by step. Change up to three cells in ways that keep it solvable, hide numbers again, and go on from there if the score went up. This goes by a quick estimate, from the easiest steps alone, and only boards that look hard enough get the full score. If that is too high, show some numbers again. After 15 changes in a row that didn't help, or 60 in all, start with another board. That is 15 to 20 times faster than making new boards until one fits.

Everything the solvers find holds in every solution, so finishing also proves that there is only one, without guessing. On a computer, medium boards typically take 0.07 to 0.3 seconds from the smallest to the largest, hard ones 0.2 to 0.8 and expert ones 0.7 to 1.3, and the slowest about 5.

### Solving steps

`steps.ts` finds the steps that a person could take, `rate.ts` gives them points and puts them into a route, and `explain.ts` is what the steps screen uses. This is separate from the solver above, which only has to be fast. Cells that a finished island leaves over, and those that crosses cut off, need no step.

| Step | What it is | Points |
| --- | --- | --- |
| One area | What all islands that fit in an area have in common | 3 |
| Different sizes | The same, without the sizes that neighbours have. Only names the neighbours it needs. | 3.4 |
| Two pairs | Two areas with two open cells each that touch at one of them: both far ends are filled | 3.9 |
| Blocking | Filling a cell would touch all that the area next to it has left | 4.15 |
| Leaving room | What the islands have in common that leave a neighbour room for one of its own, or for another size | 3.9 |
| Shared sizes | Two neighbours that can only have the same two sizes take both, so an area beside them has neither | 3.9 |

**Points** say how long a step takes to find: one more is twice as long. Where it happens matters more than what kind of step it is:

| What | Points |
| --- | --- |
| Each doubling of the open cells in the area | 0.3 |
| Each halving of the area by cells that are settled | −1.15 |
| Each area beside it | 0.33 |
| Each neighbour beyond the first whose size is needed | 1.6 |
| Each of those sizes that was worked out, but isn't on the board | 1.2 |
| Each of those neighbours that is finished | −1.15 |
| Each doubling of the open cells in the other area, if it takes two | 1.05 |
| A part of the island is there already | −0.2 |
| The island fills all that is left | −0.25 |

Every step that can be taken could be seen first, so all others shorten the wait. In recorded solves they helped less than they would independently, so their speeds add up as squares: two equally easy ones take off half a point.

These come from 4,181 moves in 164 recorded solves by one player: which steps there were to choose from, which was taken first, and how long it took. On puzzles that weren't used to find them, they went with the pauses at 0.55, against 0.20 for the points before. How far away a number is, how jagged the area is and how many cells a step fills made no difference. Shared sizes is too rare to tell, so it counts like "Leaving room".

**The score** (`routes.ts`) is the number of waits of over 40 seconds to expect, adding up the chance at each position on the way. Easy steps hardly add to it, because a puzzle that only takes long isn't difficult. Don't judge it by how well it follows the time. The difficulty that is shown is 3.3 + 0.55 × log₂ of it, which is about how hard such puzzles felt from 1 to 5.

It is the average over 16 players who take different routes, each step as often as it would be seen first. Those who get to the same position go on together. With only the easiest steps, a score says less about the long pauses in recorded solves: the rank correlation with the three longest ones, between puzzles of the same level, was 0.51, and is 0.58 now. The total number of long waits is about right, but hard puzzles have more of them than expected, and easy ones fewer. So use it to compare puzzles.

- **The steps screen has two routes,** as in Parks. The short one is for reading, and the easiest one shows what the score is based on.
- **The short route** (`shorter.ts`) has about half the pages. It always takes what finds the most for its difficulty, where two points harder has to find twice as much, and nothing over half a point harder than the hardest step that the puzzle needs. Once an area needs the sizes of its neighbours, all of them are used at once, even if that is up to two points harder than using a part, or one harder than the hardest step: in recorded solves, 131 of 141 such areas were finished in one go. All areas that only need a look at themselves share a page. So do areas that a step leaves only one island, with rings around their cells, but not what follows from those in turn. The score doesn't use this route, because players take easy steps first even if they find little.
- **The easiest route:** always the easiest step, without those that aren't needed. Areas that only need a look at themselves share a page, as long as none needs what another one shows. Each step keeps its rating among everything that could be found on the way there, also by steps that were left out.
- **Leaving room** goes through whole islands of one area. Trying one cell at a time finds the same, but it took several steps for what a player sees as one thought.
- Every board that the generator makes can be solved with these steps, as tests check.
- Changing the points changes what a seed gives, so it needs a new generator version. Scores are rounded, as browsers can differ in the last digits.

Later: following an idea over three areas would give a level above expert.

## 8. Sudoku and Killer Sudoku

### Entering numbers

The same for every puzzle where cells get a digit, also Skyscrapers and Calcudoku. The code is in `src/puzzles/numbers.ts`, `src/board/number-board.tsx` and `src/ui/number-pad.tsx`.

- Two rows of keys are always there, right above the controls. The large ones write a digit, the small ones below write it as a note. So there is no button for notes that has to be switched all the time.
- Cell first and digit first both work, without a setting. A tap on a cell selects it, and keys then write there. With nothing selected, a key picks up its digit or note, and every empty cell that is tapped gets it. Doing the same again lets go.
- The same digit again erases it. With a digit picked up, a tap on another filled cell selects that cell instead of writing over it. If a given digit is selected, keys are picked up.
- A finger can slide to the cell it wants. With a digit picked up, sliding away cancels.
- The eraser erases the digit in the selected cell, or else its notes. If there is nothing to erase, it offers to clear the board. Notes are kept under a digit and come back without it.
- The cells that can't have the same digit as the selected one are tinted, and so are equal digits. Equal notes are bold. A digit that is there often enough has a fainter key.
- With automatic marks, notes that a digit rules out aren't drawn and can't be written. They come back if the digit goes.
- Equal digits that can't be are pointed out at once. **Check** marks wrong digits, but never notes, as those can be about one of several cells. A line of text says so if the board is full but wrong.
- On a keyboard, arrows move, digits write, shift with a digit writes a note, backspace erases and escape lets go.
- The play screen leaves less room between things for these puzzles, so that all of it fits on an iPhone 16 Pro without scrolling. The rule can't be longer than two lines, or the text below the board longer than one.

### Sudoku

Every row, column and 3×3 box has the digits 1 to 9. Only 9×9, as 6×6 is nearly always trivial. Also known as Number Place, which is what most Japanese publishers call it, as Sudoku is a trademark there.

- **Medium** puzzles only need the two simplest steps: a cell with one digit left, and a digit with one place left in a row, column or box.
- **Hard** puzzles need at least three harder steps: overlaps of a box and a line, pairs, triples, X-wings and swordfish. Of random boards, 86% need none, so medium and hard are made separately.

Generation starts with a random full board and takes digits away in random order, as long as the solver can still finish with the steps of the level. Digits go in pairs, so that the pattern is the same upside down. This always gives a board, usually with 24 to 30 digits. Hard ones start again until enough harder steps are needed, eleven times on average.

The solver keeps the digits that each cell can still have (`src/puzzles/candidates.ts`) and only removes what no solution has. So finishing proves that there is one solution.

### Killer Sudoku

The rules of Sudoku, and dashed cages that add up to the small number in their corner, without equal digits. No digit is given. 9×9, and 6×6 with boxes of two rows by three columns. Also known as Sumdoku, Addoku and Samunanpure.

- Pointed out at once: equal digits in a row, column, box or cage, and cages that can't get their sum any more. Those are over it, or already have it with cells left to fill, or are full without it.
- Tints, equal digits and automatic marks count the cage as well as the row, column and box.

**The solver** adds these to the steps of Sudoku, and never guesses:

- Which digits still fit in a cage, and which ones it needs, so that they can't be elsewhere in a row, column or box that has all their places.
- Totals: a row, column or box adds up to 45, or 21 on 6×6. If one or two cells are left after taking away whole cages, their sum is known. The same goes for one or two cells that cages reach out with. This also looks at up to half of the board at once, as rows, columns or boxes side by side.

**Generation** starts with a random full board and random cages of two to five cells. Those hardly ever leave one solution, so they are repaired: a cell that stays open moves to a cage beside its own or trades places. The change is kept if no more digits are left open than before. After 150 changes it starts again.

There are no difficulties yet. Useful signs would be the hardest total that is needed, and how large the cages are.

One solution is also counted without the solver in the tests, by a separate search (`tests/killer-count.ts`).

## 9. Skyscrapers and Calcudoku

### Rules

- In both, every row and column of an N×N board has the numbers 1 to N once.
- **Skyscrapers** (also called Towers): the numbers are the heights of buildings. A clue outside the board tells how many of them can be seen from there, looking along the row or column. A building hides all lower ones behind it. Not every place has a clue.
- **Calcudoku** (also called KenKen or Mathdoku, but KenKen is a trademark): the board is divided into cages. The digits of a cage make its number with its sign. − and ÷ are only for two cells, whichever way around works. A cage can have a digit twice, though not in the same row or column.

### Variants

5×5, 6×6, 7×7 and 8×8 for both, without difficulty levels for now. No digits are given, and no cage has only one cell. 4×4 is over too quickly.

### Input and display

Digits and notes are entered as in Sudoku, see above. That includes the keys, the tints, and notes that disappear with automatic marks.

- **Skyscrapers:** a tap on a clue marks it as used, and another takes that back. It leaves the selected cell alone. The whole square beside the row or column can be touched, and sliding off it cancels. Marks can be undone and are saved, and clearing the board clears them.
- Used clues are faded, and so are those that are plainly right. Wrong ones are amber and underlined. The numbers are about 20 points high at every size.
- With clues on every side, cells are 56, 49, 43 and 39 points wide, from 5×5 to 8×8. Buildings are plain digits for now.
- **Calcudoku:** thick borders around the cages, and what they have to make in the corner of their first cell. Selecting a cell doesn't tint its cage, as digits can repeat there. Cells are 72, 60, 52 and 45 points wide.
- Everything fits on an iPhone 16 Pro without scrolling. Two lines of rules are the most there is room for.

### Broken rules that show at once

- Equal digits in a row or column.
- **Skyscrapers:** a clue is judged once everything from it up to the tallest building is filled, as nothing behind that can be seen, or once more buildings can be seen than it says. Only the clue is pointed out. If two buildings on the way are equal, it waits until that is put right.
- **Calcudoku:** a cage that is full with the wrong result, or whose + or × is already over its number.

### Generation

**Skyscrapers:** beyond 5×5 hardly any random board has one solution, even with every clue (4% at 6×6, nearly none at 7×7). So the buildings are changed until it does.

1. Fill the board at random, and solve as far as possible with all 4N clues.
2. While something is open, pick a cell that is, and trade its building with one beside it in another row or column. Trade on along those two until neither has a height twice. Keep the change if no more is open than before.
3. Start again after 40×N changes in a row without getting closer.
4. Take away clues in random order as long as the solver still finishes, down to 2N. Going lower didn't make boards take more thinking.

**Calcudoku:** random boards with random cages and signs, until the solver finishes one. Cages have 2, 3 or 4 cells (35, 40 and 25%). With some of 5 cells hardly any 8×8 works. ÷ is used for half of the pairs that allow it, since few do. Numbers over 999 are left out, as they don't fit in the corner of a cell.

Time in the app's worker, in WebKit on a busy laptop, 40 boards each:

| | Skyscrapers, median | Worst | Calcudoku, median | Worst |
|---|---|---|---|---|
| 5×5 | 6 ms | 164 ms | 5 ms | 182 ms |
| 6×6 | 12 ms | 83 ms | 10 ms | 96 ms |
| 7×7 | 48 ms | 191 ms | 22 ms | 140 ms |
| 8×8 | 244 ms | 1.7 s | 40 ms | 411 ms |

### Solving

Always the easiest step that finds something, on the digits each cell can still have:

1. **Known:** a digit goes from the rest of its row and column.
2. **Skyscrapers, limits:** a high clue keeps tall buildings away from it, and a 1 has the tallest right there.
   **Calcudoku, cages:** a cell only keeps digits that are part of some way to fill its cage.
3. **Only place:** a digit with one place left in a row or column is there.
4. **Skyscrapers, counting what is seen:** for one clue at a time, a height goes if the clue can't come out right with it there, whatever the other cells turn out to be. For example, a 3 can't stand where at least four would then be seen.
   **Calcudoku, needed:** a digit that a cage has in a row or column whichever way it is filled goes from the rest of that.
5. **Pairs:** two cells that only have the same two digits, or two digits that only have the same two places. Calcudoku also uses three.

Whatever this finds holds in every solution, so a board that it finishes has only one and takes no guessing. Trying everything confirms that in the tests, except on some of the largest boards, where it takes too long.

Later: solving steps, hints and difficulty.

## 10. Slitherlink

Also called Loop the Loop, Fences and Loopy.

### Rules

- Draw one closed loop along the edges of cells. It never branches, crosses or touches itself.
- A number tells how many of a cell's four edges are part of the loop. Cells without a number can have any.

### Variants

7×7, 9×9 and 11×11, without difficulty levels for now. The last two can be zoomed with two fingers, because an edge is about as hard to hit as a cell on a board 1.4 times as wide.

### Marking edges

Shared by puzzles with marks on edges: `src/puzzles/edges.ts`, `src/board/use-edges.ts` and `src/board/edge-touch.ts`, with the limits.

- Taps cycle an edge through line, ✕ and empty, as with cells in Nonograms and Islands. A quick second tap is part of the same step, and stays with that edge even if it lands a bit off.
- A tap goes to the nearest edge that can be marked. In the very middle of a cell it does nothing, as any edge could be meant. In the very middle of a cell it does nothing, as it isn't clear which edge is meant. The board has some room around it if its outside can be marked.
- A drag goes along the grid from point to point, around corners too, and a finger can stray about half a cell. The first edge changes as with a tap, and the others get the same mark if they are empty. A drag from a ✕ only erases ✕s.
- Going back the same way takes edges off again, so that a wrong turn can be put right before the finger is lifted.
- A drag that starts near a grid point starts there, and not on whichever edge is nearest. Near the end of a line it goes on from that end, instead of changing the last edge.
- The change is blue, with a wide pale band that shows around the finger, until the finger is lifted.
- Keyboard: the arrow keys move over the cells, and W, A, S and D mark the edges around one.

### Input and display

- Numbers fade once they have their lines, and a 0 once it has its ✕s.
- Broken rules show at once: a number with too many lines, three lines at a point, and a loop that is closed while something is missing.
- With automatic marks, off by default, crosses appear around numbers that have their lines, at points with two lines, and where a line would come to a dead end. Such crosses can lead to others.
- Check marks lines that aren't in the solution, and ✕s where there is one.
- The inside of the loop gets its colour only once the puzzle is solved, as telling inside from outside is a technique.

### Generation

1. Grow the inside of the loop from one cell. Mostly add cells that touch only one other, which makes the loop long and winding. Never leave a hole or touch at a corner only, so that there is always one loop.
2. Start again if the simplest rules can't solve it with all numbers.
3. Take away numbers in random order while the simplest rules can still solve it.
4. Take away up to half as many more as the board is wide while all rules can. Start again if the simplest rules still finish, or can't draw a single line.

Steps 3 and 4 are separate because with all rules from the start, the simplest ones couldn't draw a line on about half of the boards. That would be a hard start. A little under half of the numbers are left.

### Solving

The simplest rules:

1. **Counting:** a number has that many lines around it, and a grid point two or none.
2. **One loop:** an edge that would close a loop is out, unless that finishes the puzzle.

And then:

3. **Corners:** how many lines the two edges at a corner of a cell can have together. It depends on the number, the other edges at that point, and so on the next cell diagonally. This covers a 3 in the corner of the board, and 2s in a diagonal row between 3s.

Everything it finds holds in every solution, so finishing also proves that there is only one, without guessing.

Later: levels and solving steps. Useful signs are how often corners are needed. Telling inside from outside, which the solver doesn't use yet, could be for a level above.

## 11. Galaxies

Also called Tentai Show, Spiral Galaxies and Sym-a-Pix.

### Rules

- Divide the board into galaxies, by drawing borders on the edges of cells. Every cell belongs to one.
- Each galaxy is in one piece and has exactly one dot. It looks the same when the board is turned upside down around that dot.
- Dots are in the middle of a cell, on an edge or where four cells meet. The cells that a dot is on belong to its galaxy.

### Variants

7×7, 9×9 and 11×11, without difficulty levels for now. The last two can be zoomed. 5×5 is trivial.

### Input and display

- Edges are marked as in Slitherlink. The outside of the board and edges at a dot can't have a border, and leave their room to the others.
- Borders are solid green lines, and so is the outside of the board, as it is a border as well. The other edges are dashed, because they can still become borders, unlike the lines in puzzles where cells are marked.
- A ✕ means that the cells on both sides belong together. Most of the logic is about which dot a cell belongs to, and borders alone can't show that.
- A finished galaxy gets a soft colour, different from its neighbours. That only means that it follows the rules, not that it is right. Cells that ✕s join to a dot get a paler one.
- With automatic marks on, marking an edge of a cell that is known to belong to a dot also marks the opposite edge: a dot is on that cell, or ✕s join them. These are ordinary marks and part of the same move, so undoing takes both back, and saved games don't depend on the setting. They go through line, ✕ and empty together, and never replace a different mark.
- The setting also shows borders and ✕s that must be there because the opposite edge has one, or is on the outside of the board. This is for cells that only later turn out to belong to a dot, and for those that no ✕ joins to it: when borders and the cells of other dots leave a cell a way to one dot only, the cell and the one opposite it belong to that dot. Cells that could only be settled by trying shapes are left to the player. These aren't marks: they can't be changed, and go away when what they follow from does. If the last borders missing are among them, they are added as a move, so that the puzzle is solved.
- Broken rules show at once: cells that are cut off from every dot, or from the cell opposite them around the only dot they have. A region with several dots isn't wrong, only unfinished.
- When every galaxy is right and there are borders inside some, a line says so.
- Check marks borders that aren't in the solution, and ✕s where there is one.

### Generation

1. Fill the board one galaxy at a time. Take a free cell with hardly any free neighbours, pick a centre nearby, preferring those with a lot of room, and grow in opposite pairs to between 5 and 12 cells, mostly along thin arms.
2. Replace dull galaxies, which are small or rectangles, along with some of their neighbours. Keep changes that don't make it duller. Without this, a third would be pairs of cells.
3. While some cells can't be solved, replace galaxies there, and keep changes that don't leave more cells open. Start again after 300 changes.

Most boards need no repair: 87% at 7×7 and 64% at 11×11. Galaxies have a little over 5 cells on average, and a tenth are single cells.

### Solving

The solver keeps which dots each cell could belong to:

1. **Opposite:** a cell can only belong to a dot if the cell opposite it can, and both always go together.
2. **Reach:** a cell can only belong to a dot if others that could as well lead there.
3. **Only one:** a cell that only one dot can have belongs to it.
4. **Way through:** if a galaxy has to pass through a cell to get to one of its own, that belongs to it too.

Everything it finds holds in every solution, so finishing also proves that there is only one, without guessing.

Later: levels and solving steps. The last rule is needed in one of ten 7×7 boards and four of ten 11×11 boards, so it could make a harder level.

## 12. LITS

Nikoli first published this puzzle as Nuruomino.

### Rules

- The grid is divided into areas. Each gets one piece: four connected filled cells in the shape of an L, I, T or S, turned or mirrored in any way.
- Equal pieces never touch along an edge. They may be in areas side by side otherwise, as in the published puzzles.
- All filled cells are connected.
- No 2×2 square is completely filled.

### Variants

8×8, 10×10 and 12×12 with 9, 15 and 21 areas, without difficulty levels for now. 12×12 zooms with two fingers, as in Nonograms.

### Input

- Taps and drags work as in Islands. A drag that fills stays in the area it started in.
- Filled cells of an area that share an edge grow together. They are grey until they are one of the four pieces, right or wrong. Then they get the colour of that piece. There are no letters on them, as the shape tells the same as the colour.
- Broken rules show at once: a full 2×2 square, an area with more than four filled cells or with four that aren't a piece, and equal pieces that touch.
- Optional auto-✕ in the rest of areas with four filled cells, and on the last cell of a 2×2 square. As elsewhere, they can't be painted over.

### Generation

Dividing a board at random practically never gives a single solution, and neither does repairing it cell by cell. So the board can be solved from the start and stays that way:

1. Place the pieces one by one, each touching an earlier one. At first the areas are nothing but their pieces.
2. Give the other cells to areas beside them, one by one in random order. A cell is only added if the solver below still finds that it is empty, because the rest could be solved before. Often another place for that one piece already shows that it doesn't work, which is quicker to find out.
3. When cells are left over, or an area has fewer than 5, take some cells near one of those out of their areas again, or move a piece there, and go on. Keep the change if no more is missing than before. Start again after 200 changes.
4. Start again if the puzzle can be solved without the rule that everything is connected, as that would be pointless.

Areas have 5 to 12 cells, 7 on average. Four would give the piece away. With fewer and larger areas it takes much longer, and many more pieces don't fit.

### Solving

The solver keeps a list of where the piece of each area can still lie:

1. **One area:** a cell in all of those places is filled, and one in none is empty. Places that would complete a 2×2 square are out.
2. **Two areas:** a piece can't lie where it would clash with every place left in an area beside it. Only areas with at most 6 places left are used for this, so that a person can follow.
3. **Connecting:** a cell is filled if the others can't be connected without it, and parts of the board that are cut off are empty.
4. **Cutting off:** a piece can't lie where it would leave no way through its area that the others need.

Everything it finds holds in every solution, so finishing also proves that there is only one, without guessing.

Later: solving steps, hints and difficulty. The hardest step that a puzzle needs is a good start.

## 13. Light Up

Also called Akari, or Bijutsukan in Japan.

### Rules

- Every open cell has to be lit. A bulb lights its own cell and all it can see in the four directions, up to a wall or the edge.
- No bulb shines on another.
- A number on a wall is how many bulbs are directly beside it. Not every wall has one.

### Variants

8×8, 10×10 and 12×12, the last with zoom, without difficulty levels for now. On 7×7 more than a third of the boards take only the simplest steps.

### Input

- Taps go from empty to bulb to ✕ and back to empty, as in Nonograms.
- A drag never places bulbs, because those in line would shine on each other (`fillsOne` in `filling.ts`). From an empty cell or a bulb it crosses out, and from a ✕ it erases. If it reaches no cell that can be crossed out, such as when slipping onto a wall, it counts as a tap.
- Walls can't be marked. A drag that starts on one crosses out.
- The light changes when the finger is lifted. Otherwise whole lines would flash at the start of each drag, where the first cell has a bulb for a moment.
- Numbers are faded once they have their bulbs, right or wrong. A 0 only is once every cell beside it is lit or crossed out, or it would be faded from the start.
- Bulbs that shine on each other are pointed out at once, with a dashed line between them, and so are numbers with too many bulbs. Both use a stronger amber than other puzzles, to stand out from the light.
- Once all numbers are right, a line below the board says how many cells are still dark.
- Optional auto-✕ in dark cells beside numbers that have all their bulbs. Lit cells don't get any, as the light says the same. With the setting on, neither can be marked.

### Generation

1. Place walls at random until 22% of the cells have one, always two at a time, so that half a turn leaves them as they are. No 2×2 blocks, and no open cell that sees no other. With 15% hardly any board has a single solution.
2. Put bulbs in random dark cells until everything is lit.
3. Solve it with all numbers shown, and start again if that doesn't finish.
4. Leave out numbers in random order as long as the solver still finishes. A little over half of the walls keep theirs.
5. Start again if the direct steps below are enough, as in Bridges.

It takes 3, 11 and 31 milliseconds in a typical case on a computer, and at most 0.3 seconds in 500 boards of the largest size.

### Solving

**Direct steps:**

1. **Lit:** a lit cell has no bulb.
2. **Number:** one with all its bulbs has no others beside it, and one that needs all its open cells gets bulbs there.
3. **Only place:** a dark cell that can only be lit from one place has a bulb there.

**Others:**

4. **Blocked:** a bulb can't go where it would leave a cell dark for good, or a number short, by what it lights and the numbers it completes. Nothing is followed further.
5. **Two numbers:** if one needs at least as many bulbs in the cells they share as the other can have, the other has none elsewhere, and all other open cells of the first have bulbs.

Everything they find holds in every solution, so finishing also proves that there is only one.

Later: solving steps, hints and difficulty. How often a bulb has to be imagined is a useful sign, and how far away the cell is that would stay dark. Following an idea over several steps would give a harder level, but hardly any more boards.

## 14. Shared interface

### Screens

- **Home:** one large tile per puzzle, with other names people may know it by in small print. Names that don't fit slide past once, after the page has been still for a moment. The tile continues the saved game if there is one, with a separate New button.
- **New game:** pieces per row, difficulty and board. Remembers the last choice. Changing one keeps the others as close as possible. A certain puzzle can be played from its seed.
- **Play:** board in the middle, controls at the bottom within thumb reach, minimal header. The row at the bottom only has what is used all the time: undo, redo, the puzzle's tool and, for number puzzles, erase. A menu has the rest by name, with what is used most closest to the thumb: hint, check, solving steps, pause and clear.
- **Complete:** a short, calm finish on the play screen, with the time and Next puzzle.
- **Steps:** the logical solution, one page at a time until the puzzle is solved. Pieces that a step makes possible are shown with it, those possible at the same time are shown together, and once only placements are left they share one numbered page. Where a puzzle has both, there is a choice between the shortest and the easiest route. Shows the puzzle's score, the difficulty of each step, and how those of the easiest route add up. For tuning difficulty, and a basis for hints. "Play from before this step" puts that position on the board, to look for other ways to go on. Undo doesn't go behind it, and the steps screen returns to the same page.
- **History:** every game that something was done in, by day, with its time, difficulty and how hard it felt. A past game shows its board, its steps where there are any, and can be played again or, if it isn't finished, continued. Solves recorded before there was a history are added to it once.
- **Your solve:** questions about a recorded solve.
- **Recorded solves:** how many there are, with saving, sending and deleting.
- **Play it again:** a solved puzzle can be started again from an empty board.
- **Settings:** theme, auto-✕ per puzzle, timer, backup.
- **How to play:** a short illustrated page per puzzle.

### Behaviour

- Unlimited undo and redo. One drag counts as one step.
- Save after every move. Reopening the app returns to the exact position.
- One current game per puzzle type. Starting another moves it to the history, so nothing is lost. If nothing was done in it, it is dropped.
- **Check** marks mistakes on request. Mistakes are never flagged automatically.
- **Broken rules** that anyone can see at a glance, such as two equal digits in a row, are pointed out at once in the newer puzzles (`findConflicts`). They only depend on the rules and the player's marks, never on the solution, and look different from what Check shows. Whatever takes several steps to find out is left to the player.
- **Hints** come in two stages, for puzzles with solving steps. First the board shows where to look, with the name of the technique and a question that leads to the step. The player can go on from there, or have the step explained and filled in, which is one step to undo. An explanation can take several pictures. A what-if in Parks has one for each link of its reasoning: the group it is about, which of its cells the trees imagined so far rule out, and where its own tree would have to go. If the board contains a mistake, that is pointed out first.
- **Which step:** the first one of the easiest way to finish from the player's position (`findHint`), without steps that lead nowhere. It goes by the marks and written sizes on the board. What follows without thought counts as known, even if it isn't crossed out. In Parks, a tree that has only one place left comes first. In Islands, a hint takes in all neighbours that matter for an area, not just some.
- Timer hidden by default. Clear asks for confirmation, and can be undone like any other move.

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

### Recorded solves

For checking the difficulty score against real play. The format is in `src/solves/types.ts`.

- **Keep what happened, not what it might mean.** Every touch, move, undo and check is kept with its real time, along with the times that the player left the app, came back or paused. Time away, slips and which step a move belongs to are worked out afterwards, so that can be improved and done again for old recordings.
- **Questions after solving,** all optional: how hard it felt from 1 to 5 (the time and the other questions only appear after that, as knowing the time would sway the answer), whether the player was distracted, and what they spotted after their longest pause. The last one is needed because different techniques can lead to the same marks.
- **Context:** the full puzzle, the version of the app, whether crosses are automatic, whether the puzzle is played again and whether its score was visible.
- **Players:** each device makes up a random ID. That tells players apart without knowing who they are. One person with two devices, or who deletes the app, counts as several players. The other way around, solves by someone else on the same device can be listed in `data/solves/not-me.txt`, and are then left out.
- **Collecting:** save to a file, or send to `npm run solves`, which keeps each solve in `data/solves/`. Files saved by the app can also be put there directly. That folder is personal and not in git. The app is on HTTPS, so a phone can only send to an address that has it too.
- **Comparing:** `npm run analyse` shows how well the scores agree with how hard puzzles felt and with the longest pause, and what the player was looking at during each pause. None of these is the truth. Ratings are swayed by the intended grade, the time taken and recent puzzles, and time also grows with the number of steps, however easy they are. So only change the score for what several of them show over many puzzles. If the player looked at the steps before the end, only what came before counts, and the solve is listed separately. Drawing an outline doesn't end a pause, because the position is still the same.
- **Matching moves to steps:** `scripts/match-steps.ts` finds the easiest explanation for each move after a pause: one step, or up to three worked out before marking anything. Chains are rated as a puzzle with just those steps would be, so a hard step only explains a move if simple ones can't do so more easily. It shows what would have been easiest to see, not what the player saw. `npm run analyse:islands` does this for Islands, and lists moves that were quick although their steps are rated as hard. There may be a simpler way that the solver doesn't know.
- **Before asking others to share theirs:** say what is recorded and why, let them have it deleted, and find somewhere to send it that is always on.

## 15. Testing

- For every puzzle type and variant, check at least 200 puzzles. Check that each has one solution, is solved logically, and has the requested difficulty (for prepared puzzles, score just a few again). Run a smaller set on every change and the full set on demand.
- Compare the fast solver with a simple brute-force solver on small boards.
- Every hint must agree with the unique solution.
- The same seed, options and version give the same puzzle.
- Undoing every move returns to the initial state.
- Saving and loading gives back an identical game.
- Benchmark generation. Initial target: a typical wait under 2 seconds on a recent iPhone when the queue is empty.

## 16. Build order

Finish and check each stage on a real iPhone before starting the next.

1. **Foundation:** project setup, app shell, theming, offline install, deployment.
2. **Parks, K=1:** generator, both solvers, board, undo, saving and Check.
3. **Parks, K=2:** paired regions, extra techniques and grading. Tune sizes.
4. **Hints:** the shared two-stage system, using Parks.
5. **Bridges:** random boards first, then solving steps and difficulty.
6. **Nonograms:** random grids first, then nicer patterns, solving steps and difficulty.
7. **Islands:** random boards first, then solving steps and difficulty.
8. **Polish:** statistics, backup, how-to-play pages, accessibility pass.

## 17. Not in the first version

Daily puzzles, picture nonograms, other puzzle types, cloud sync, accounts, and App Store release. Avoid choices that would make these hard to add.
