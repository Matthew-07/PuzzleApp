# Puzzles

A personal, ad-free puzzle app that works offline. See [SPEC.md](SPEC.md) for the plan.
The spec is a guide rather than a contract.

Play it at <https://matthew-07.github.io/PuzzleApp/>. On iPhone, open it in Safari,
tap Share, then Add to Home Screen.

## Development

Needs the Node version in `.nvmrc`.

```sh
npm install
npm run dev        # local server
npm test           # unit tests
npm run test:full  # the same, with 200 generated puzzles per variant and timings
npm run test:e2e   # browser tests against a production build
npm run build      # type check and build into dist/
npm run solves     # receive recorded solves from the app, see scripts/solves.ts
npm run analyse    # compare the difficulty scores with the solves in data/solves/
npm run analyse:islands  # compare the moves in Islands with its solving steps
npm run levels     # find puzzles for every level, see scripts/prepare.ts
npm run icons      # re-render app icons from public/favicon.svg
```

The browser tests need Chromium: `npx playwright install --with-deps chromium`.

Pushing to `main` runs the tests and deploys to GitHub Pages.
