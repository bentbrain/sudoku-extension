import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

const manifest = JSON.parse(readFileSync("dist/manifest.json", "utf8"));
const contentScript = readFileSync(`dist/${manifest.content_scripts[0].js[0]}`, "utf8");

function createContentScript(entries, { sessionStorageLength = 0, failingKey } = {}) {
  const values = new Map(entries);
  let listener;
  const context = createContext({
    chrome: { runtime: { onMessage: { addListener(callback) { listener = callback; } } } },
    window: { location: { href: "https://sudokupad.app/test" } },
    localStorage: {
      get length() { return values.size; },
      key(index) { return [...values.keys()][index]; },
      getItem(key) {
        if (key === failingKey) throw runInContext('new Error("The operation is insecure.")', context);
        return values.get(key);
      },
    },
    sessionStorage: { length: sessionStorageLength },
  });
  runInContext(contentScript, context);
  return listener;
}

function readSnapshot(entries, options) {
  let response;
  createContentScript(entries, options)({ type: "READ_SUDOKUPAD_STORAGE" }, {}, (value) => { response = value; });
  return JSON.parse(JSON.stringify(response));
}

test("built extension includes the popup and a standalone content script", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.ok(existsSync(`dist/${manifest.action.default_popup}`));
  assert.deepEqual(manifest.host_permissions, ["https://sudokupad.app/*"]);
  assert.ok(!(manifest.permissions ?? []).includes("tabs"));
  assert.ok(!/\bimport\s/.test(contentScript));
});

test("content script reads real SudokuPad keys and ignores invalid entries", () => {
  const listener = createContentScript([
    ["progress_easy", JSON.stringify({ shortid: "nyt/20261014easy", time: 42 })],
    ["progress_invalid", "broken"],
    ["progress_unrelated", JSON.stringify({ shortid: "other-puzzle" })],
    ["svencodes_puzzlecounterincremented", JSON.stringify({
      "newyorktimes-october14,2026hard": "c",
      "newyorktimes-october14,2026medium": "pending",
    })],
  ]);
  let response;
  assert.equal(listener({ type: "READ_SUDOKUPAD_STORAGE" }, {}, (value) => { response = value; }), false);
  assert.equal(response.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(response.snapshot.progress)), [{
    date: "2026-10-14", difficulty: "easy", puzzleId: "nyt/20261014easy", shortid: "nyt/20261014easy", updatedAt: 42,
  }]);
  assert.deepEqual(JSON.parse(JSON.stringify(response.snapshot.completions)), [{ date: "2026-10-14", difficulty: "hard" }]);
  assert.equal(response.snapshot.href, "https://sudokupad.app/test");
});

test("content script does not respond to unrelated messages", () => {
  const listener = createContentScript([]);
  let responded = false;
  assert.equal(listener({ type: "unrelated" }, {}, () => { responded = true; }), false);
  assert.equal(responded, false);
});

test("content script keeps SudokuPad's puzzle id and ignores a non-numeric time", () => {
  const { snapshot } = readSnapshot([
    ["progress_a", JSON.stringify({ shortid: "nyt/20260102medium", puzzleId: "abc123", time: "42" })],
  ]);
  assert.deepEqual(snapshot.progress, [{
    date: "2026-01-02", difficulty: "medium", puzzleId: "abc123", shortid: "nyt/20260102medium",
  }]);
});

test("content script accepts only NYT daily short ids", () => {
  const { snapshot } = readSnapshot([
    ["progress_expert", JSON.stringify({ shortid: "nyt/20261014expert" })],
    ["progress_short_date", JSON.stringify({ shortid: "nyt/2026101easy" })],
    ["progress_prefixed", JSON.stringify({ shortid: "x/nyt/20261014easy" })],
    ["progress_suffixed", JSON.stringify({ shortid: "nyt/20261014easy2" })],
    ["progress_number", JSON.stringify({ shortid: 20261014 })],
    ["easy", JSON.stringify({ shortid: "nyt/20261014easy" })],
  ]);
  assert.deepEqual(snapshot.progress, []);
});

test("content script normalizes every month name and pads single-digit days", () => {
  const months = ["january", "february", "march", "april", "may", "june", "july", "august",
    "september", "october", "november", "december"];
  const completed = Object.fromEntries(months.map((month) => [`newyorktimes-${month}3,2026easy`, "c"]));
  const { snapshot } = readSnapshot([["svencodes_puzzlecounterincremented", JSON.stringify(completed)]]);
  assert.deepEqual(
    snapshot.completions.map((entry) => entry.date),
    months.map((_, index) => `2026-${String(index + 1).padStart(2, "0")}-03`),
  );
});

test("content script skips unknown completion keys", () => {
  const { snapshot } = readSnapshot([["svencodes_puzzlecounterincremented", JSON.stringify({
    "newyorktimes-smarch3,2026easy": "c",
    "newyorktimes-march3,2026expert": "c",
    "guardian-march3,2026easy": "c",
    "newyorktimes-march31,2026hard": "c",
  })]]);
  assert.deepEqual(snapshot.completions, [{ date: "2026-03-31", difficulty: "hard" }]);
});

test("malformed completion data does not drop stored progress", () => {
  const { snapshot } = readSnapshot([
    ["svencodes_puzzlecounterincremented", "{broken"],
    ["progress_empty", ""],
    ["progress_easy", JSON.stringify({ shortid: "nyt/20261014easy", time: 1 })],
  ]);
  assert.deepEqual(snapshot.completions, []);
  assert.deepEqual(snapshot.progress.map((entry) => entry.shortid), ["nyt/20261014easy"]);
});

test("content script reports storage key counts", () => {
  const { snapshot } = readSnapshot([["a", "1"], ["b", "2"]], { sessionStorageLength: 4 });
  assert.equal(snapshot.localStorageKeyCount, 2);
  assert.equal(snapshot.sessionStorageKeyCount, 4);
});

test("content script reports a storage read failure instead of throwing", () => {
  const response = readSnapshot(
    [["progress_easy", JSON.stringify({ shortid: "nyt/20261014easy" })]],
    { failingKey: "progress_easy" },
  );
  assert.deepEqual(response, { ok: false, error: "The operation is insecure." });
});
