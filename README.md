# NYT Sudoku Progress

A small, read-only Chrome extension for finding unfinished NYT Sudoku games
played through SudokuPad.

<p align="center">
  <img
    src="docs/screenshots/overview.png"
    alt="NYT Sudoku Progress extension popup"
    width="360"
  />
</p>

## Features

- Shows the last 90 days of Easy, Medium, and Hard puzzles
- Distinguishes completed, started, and untouched games
- Hides days where every puzzle is complete
- Filters the list by date text (`YYYY-MM-DD`) and difficulty
- Opens any puzzle directly in SudokuPad
- Refreshes progress without reloading the extension
- Keeps all progress data in the browser

## Privacy

The extension does not collect, store, or transmit personal data.

It runs only on `sudokupad.app`, where a content script reads the local storage
entries SudokuPad uses for NYT puzzle progress. The popup requests a snapshot
from an open SudokuPad tab and renders it locally. There are no analytics,
external API calls, accounts, or backend services.

## Install from source

Requirements:

- Chrome or another Chromium browser with Manifest V3 support
- [Bun](https://bun.sh/)
- [Node.js](https://nodejs.org/) 24 or later, to run the tests

Build the extension:

```sh
bun install
bun run build
```

Then load it in Chrome:

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose the generated `dist` directory.
5. Open a puzzle on [SudokuPad](https://sudokupad.app/), then open the
   extension popup.

Rebuild and reload the unpacked extension after making source changes.

## Development

```sh
bun run dev
```

The Vite development server serves the popup at
`http://127.0.0.1:5173/popup.html` for iterating on the UI. Browser extension
APIs are available only when the built extension is loaded in a Chromium
browser, so the popup cannot read SudokuPad progress from the development
server.

Create a production build in `dist` with:

```sh
bun run build
```

## Checks

```sh
bun run knip    # report unused files, exports and dependencies
bun run build   # type-check and build the extension
bun run test    # run the Node test suite
```

Run `bun run build` before `bun run test`: the extension tests load the built
manifest and content script from `dist`. CI runs `bun install --frozen-lockfile`
and these three commands on every pull request and on pushes to `main`.

## How it works

```text
SudokuPad local storage
        │
        ▼
Manifest V3 content script
        │ read-only snapshot
        ▼
Extension popup
        │
        └── links back to individual SudokuPad puzzles
```

The content script recognizes SudokuPad's stored NYT puzzle identifiers and
completion markers. The popup normalizes those values into daily progress and
fills in missing puzzles for a rolling 90-day window.

## Project structure

```text
public/manifest.json    Chrome extension manifest
popup.html              Popup entry page
src/App.tsx             Popup interface
src/content.ts          Reads SudokuPad progress from local storage
src/chrome.ts           Popup-to-tab messaging adapter
src/storage-parser.ts   Normalizes progress and completion records
src/types.ts            Shared progress types
src/components/ui/      Popup UI components
tests/                  Node test suite
```

## Disclaimer

This is an independent project and is not affiliated with The New York Times
or SudokuPad.

## License

[MIT](LICENSE)
