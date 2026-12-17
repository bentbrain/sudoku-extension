import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readSudokuPadStorage } from "../src/chrome.ts";

const snapshot = {
  href: "https://sudokupad.app/nyt/20261014easy",
  readAt: 1,
  progress: [],
  completions: [],
  localStorageKeyCount: 0,
  sessionStorageKeyCount: 0,
};

function stubChrome({ tabs, response }) {
  const calls = { queries: [], messages: [] };
  globalThis.chrome = {
    tabs: {
      async query(queryInfo) {
        calls.queries.push(queryInfo);
        return tabs;
      },
      async sendMessage(tabId, message) {
        calls.messages.push({ tabId, message });
        if (response instanceof Error) throw response;
        return response;
      },
    },
  };
  return calls;
}

afterEach(() => {
  delete globalThis.chrome;
});

test("reads from the active SudokuPad tab", async () => {
  const calls = stubChrome({
    tabs: [{ id: 3, active: false }, { id: 7, active: true }],
    response: { ok: true, snapshot },
  });

  assert.deepEqual(await readSudokuPadStorage(), snapshot);
  assert.deepEqual(calls.queries, [{ url: ["https://sudokupad.app/*"] }]);
  assert.deepEqual(calls.messages, [{ tabId: 7, message: { type: "READ_SUDOKUPAD_STORAGE" } }]);
});

test("falls back to the first SudokuPad tab when none is active", async () => {
  const calls = stubChrome({
    tabs: [{ id: 3, active: false }, { id: 4, active: false }],
    response: { ok: true, snapshot },
  });

  await readSudokuPadStorage();
  assert.equal(calls.messages[0].tabId, 3);
});

test("asks for a SudokuPad tab when none is open", async () => {
  const calls = stubChrome({ tabs: [], response: { ok: true, snapshot } });

  await assert.rejects(readSudokuPadStorage(), {
    message: "Open a SudokuPad tab, then reopen this popup.",
  });
  assert.equal(calls.messages.length, 0);
});

test("surfaces the content script's error message", async () => {
  stubChrome({ tabs: [{ id: 3, active: true }], response: { ok: false, error: "Storage blocked" } });

  await assert.rejects(readSudokuPadStorage(), { message: "Storage blocked" });
});

test("reports a generic error when the tab sends no response", async () => {
  stubChrome({ tabs: [{ id: 3, active: true }], response: undefined });

  await assert.rejects(readSudokuPadStorage(), { message: "Unable to read SudokuPad storage." });
});

test("passes through messaging failures from a tab without the content script", async () => {
  stubChrome({
    tabs: [{ id: 3, active: true }],
    response: new Error("Could not establish connection. Receiving end does not exist."),
  });

  await assert.rejects(readSudokuPadStorage(), {
    message: "Could not establish connection. Receiving end does not exist.",
  });
});
