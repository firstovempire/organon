// Тесты site/recall.js: в каких днях виден блок «Повторение». Запуск: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { recallOpenOn } = require(path.join(__dirname, "..", "site", "recall.js"));

const REVIEWED = ["2026-12-08", "2026-12-09"];

test("сегодня блок виден всегда, даже если день уже разобран", () => {
  assert.equal(recallOpenOn("2026-12-12", "2026-12-12", []), true);
  assert.equal(recallOpenOn("2026-12-12", "2026-12-12", ["2026-12-12"]), true);
});

test("после полуночи вчерашний день без разбора сохраняет блок", () => {
  assert.equal(recallOpenOn("2026-12-11", "2026-12-12", REVIEWED), true);
  assert.equal(recallOpenOn("2026-12-10", "2026-12-12", REVIEWED), true);
});

test("разобранный день блок теряет", () => {
  assert.equal(recallOpenOn("2026-12-09", "2026-12-12", REVIEWED), false);
  assert.equal(recallOpenOn("2026-12-11", "2026-12-12", [...REVIEWED, "2026-12-11"]), false);
});

test("дни до последнего разбора блок не получают, даже без своего разбора", () => {
  assert.equal(recallOpenOn("2026-11-29", "2026-12-12", REVIEWED), false);
  assert.equal(recallOpenOn("2026-12-07", "2026-12-12", REVIEWED), false);
});

test("будущий день блока не показывает", () => {
  assert.equal(recallOpenOn("2026-12-13", "2026-12-12", REVIEWED), false);
});

test("без единого разбора прошлые дни блока не показывают", () => {
  assert.equal(recallOpenOn("2026-12-11", "2026-12-12", []), false);
});

test("разбор сегодняшнего дня не закрывает вчерашний", () => {
  assert.equal(recallOpenOn("2026-12-11", "2026-12-12", [...REVIEWED, "2026-12-12"]), true);
});
