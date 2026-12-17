import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { buildDayProgress } from "../src/storage-parser.ts";

const originalTimeZone = process.env.TZ;

afterEach(() => {
  if (originalTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimeZone;
});

function localNoon(year, monthIndex, day) {
  return new Date(year, monthIndex, day, 12);
}

function dates(days) {
  return days.map((day) => day.date);
}

test("a completion wins over progress for the same game", () => {
  const progress = [
    { date: "2026-10-14", difficulty: "hard", puzzleId: "a", shortid: "nyt/20261014hard", updatedAt: 5 },
    { date: "2026-10-14", difficulty: "easy", puzzleId: "b", shortid: "nyt/20261014easy", updatedAt: 7 },
  ];
  const completions = [{ date: "2026-10-14", difficulty: "hard" }];

  const [day] = buildDayProgress(progress, completions, { includeDaysBack: 0 });

  assert.deepEqual(day, {
    date: "2026-10-14",
    games: { easy: "started", medium: "not-started", hard: "completed" },
    updatedAt: 7,
  });
});

test("a completion without stored progress still marks the game completed", () => {
  const [day] = buildDayProgress([], [{ date: "2026-10-14", difficulty: "medium" }], {
    includeDaysBack: 0,
  });

  assert.deepEqual(day.games, { easy: "not-started", medium: "completed", hard: "not-started" });
});

test("the latest progress time is kept when one day has several entries", () => {
  const progress = [
    { date: "2026-10-14", difficulty: "easy", puzzleId: "a", shortid: "a", updatedAt: 90 },
    { date: "2026-10-14", difficulty: "medium", puzzleId: "b", shortid: "b", updatedAt: 30 },
    { date: "2026-10-14", difficulty: "hard", puzzleId: "c", shortid: "c" },
  ];

  const [day] = buildDayProgress(progress, [], { includeDaysBack: 0 });

  assert.equal(day.updatedAt, 90);
});

test("fills the default 90-day window ending today with untouched games", () => {
  const days = buildDayProgress([], [], { today: localNoon(2026, 9, 14) });

  assert.equal(days.length, 90);
  assert.equal(days[0].date, "2026-10-14");
  assert.equal(days[89].date, "2026-07-17");
  assert.equal(new Set(dates(days)).size, 90);
  assert.ok(
    days.every((day) => Object.values(day.games).every((status) => status === "not-started")),
  );
});

test("window days cross month, year and leap-day boundaries", () => {
  assert.deepEqual(
    dates(buildDayProgress([], [], { today: localNoon(2026, 0, 1), includeDaysBack: 3 })),
    ["2026-01-01", "2025-12-31", "2025-12-30"],
  );
  assert.deepEqual(
    dates(buildDayProgress([], [], { today: localNoon(2028, 2, 1), includeDaysBack: 2 })),
    ["2028-03-01", "2028-02-29"],
  );
});

test("stored days merge into the window once and older days are kept, newest first", () => {
  const days = buildDayProgress(
    [{ date: "2026-10-13", difficulty: "easy", puzzleId: "a", shortid: "a", updatedAt: 1 }],
    [{ date: "2026-01-02", difficulty: "hard" }],
    { today: localNoon(2026, 9, 14), includeDaysBack: 3 },
  );

  assert.deepEqual(dates(days), ["2026-10-14", "2026-10-13", "2026-10-12", "2026-01-02"]);
  assert.equal(days[1].games.easy, "started");
  assert.equal(days[3].games.hard, "completed");
});

test("today is the local calendar date east of UTC", () => {
  process.env.TZ = "Australia/Brisbane";
  const today = new Date(2026, 9, 14, 0, 30);

  assert.deepEqual(dates(buildDayProgress([], [], { today, includeDaysBack: 2 })), [
    "2026-10-14",
    "2026-10-13",
  ]);
});

test("the window does not skip or repeat days across a daylight saving change", () => {
  process.env.TZ = "America/New_York";
  const today = new Date(2026, 2, 9, 0, 15);

  assert.deepEqual(dates(buildDayProgress([], [], { today, includeDaysBack: 4 })), [
    "2026-03-09",
    "2026-03-08",
    "2026-03-07",
    "2026-03-06",
  ]);
});
