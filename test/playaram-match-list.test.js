"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../public/playaram.js"), "utf8");

const match = (gameId, playedAt, fields = {}) => ({
  gameId, playedAt, order: gameId, champion: "Lux", victory: false, items: [],
  detailed: true, kills: 2, deaths: 1, assists: 4, kdaRatio: 6, ...fields,
});

function fixture() {
  const keys = ["playedAt", "champion", "victory", "durationSeconds", "kills", "deaths", "assists", "kdaRatio", "damageDealt", "dpm", "gold", "gpm", "items"];
  const attrs = Object.fromEntries(keys.map((key) => [key, new Map()]));
  const rows = {};
  const count = {};
  const $ = (id) => ({
    matchesTab: { querySelectorAll: () => keys.map((key) => ({
      dataset: { matchSort: key },
      closest: () => ({
        setAttribute: (attr, value) => attrs[key].set(attr, value),
        removeAttribute: (attr) => attrs[key].delete(attr),
      }),
    })) },
    playaramMatchCount: count,
    playaramMatchRows: rows,
  })[id];
  const matches = Object.freeze([
    match(1, "2026-11-27", { champion: "Jinx", victory: true, durationSeconds: 730, durationText: "12m 10s", damageDealt: 12000, gold: 6000, items: ["B"] }),
    match(2, "2026-11-29", { damageDealt: 11000, gold: 5500, durationSeconds: 610, kills: 8, deaths: 4, assists: 1, kdaRatio: 2.25, items: ["A"] }),
    match(3, "2026-11-28", { detailed: false, damageDealt: null }),
  ]);
  const state = { data: { matches }, matchSort: "playedAt", matchDirection: "desc" };
  const formatNumber = (value) => value == null ? "—" : String(Math.round(value));
  const context = vm.createContext({
    $, state, number: formatNumber, decimal: (value) => value == null ? "—" : value.toFixed(1), escapeHtml: String, matchTime: String, displayChampion: String,
    championIcon: () => "<img>", itemInfo: (name) => ({ ja: name }), itemIcon: (name) => `[${name}]`,
    matchHref: (id) => `./playaram-match.html?gameId=${id}&source=upload`,
  });
  vm.runInContext(source.slice(source.indexOf("const matchKda"), source.indexOf("function renderChampions")), context);
  const order = (key, direction) => {
    state.matchSort = key;
    state.matchDirection = direction;
    context.renderMatches();
    return [...rows.innerHTML.matchAll(/gameId=(\d+)/g)].map((m) => Number(m[1]));
  };
  return { attrs, count, matches, rows, order };
}

test("match list combines champions, preserves the source, and renders the original overview fields", () => {
  const f = fixture();
  assert.deepEqual(f.order("playedAt", "desc"), [2, 3, 1]);
  assert.equal(f.count.textContent, "3試合");
  assert.match(f.rows.innerHTML, /Jinx.*WIN.*12m 10s.*<td>2<\/td><td>1<\/td><td>4<\/td><td>6.0<\/td><td>12000<\/td><td>986<\/td><td>6000<\/td><td>493<\/td>.*\[B\].*gameId=1&source=upload/);
  assert.deepEqual(f.matches.map((m) => m.gameId), [1, 2, 3]);
});

test("date, champion, outcome, time, K/D/A, efficiency stats and items sort, keeping missing stats last", () => {
  const f = fixture();
  for (const [key, ascending, descending] of [
    ["playedAt", [1, 3, 2], [2, 3, 1]], ["champion", [1, 2, 3], [2, 3, 1]],
    ["victory", [2, 3, 1], [1, 2, 3]], ["durationSeconds", [2, 1, 3], [1, 2, 3]],
    ["kills", [1, 2, 3], [2, 1, 3]], ["deaths", [1, 2, 3], [2, 1, 3]], ["assists", [2, 1, 3], [1, 2, 3]],
    ["kdaRatio", [2, 1, 3], [1, 2, 3]], ["damageDealt", [2, 1, 3], [1, 2, 3]], ["gold", [2, 1, 3], [1, 2, 3]],
    ["dpm", [1, 2, 3], [2, 1, 3]], ["gpm", [1, 2, 3], [2, 1, 3]],
    ["items", [2, 1, 3], [1, 2, 3]],
  ]) {
    assert.deepEqual(f.order(key, "asc"), ascending, key);
    assert.equal(f.attrs[key].get("aria-sort"), "ascending");
    assert.deepEqual(f.order(key, "desc"), descending, key);
    assert.equal(f.attrs[key].get("aria-sort"), "descending");
    assert.equal(Object.values(f.attrs).filter((attrs) => attrs.has("aria-sort")).length, 1);
  }
});


test("per-minute stats preserve real zeroes but not unavailable totals or duration", () => {
  const ctx = vm.createContext({});
  vm.runInContext(source.slice(source.indexOf("const matchStat"), source.indexOf("function renderMatches")), ctx);
  const stat = (entry, key) => vm.runInContext(`matchStat(${JSON.stringify(entry)}, "${key}")`, ctx);
  for (const [key, total] of [["dpm", "damageDealt"], ["gpm", "gold"]]) {
    assert.equal(stat({ [total]: 0, durationSeconds: 120 }, key), 0);
    assert.equal(stat({ [total]: 1000, durationSeconds: 120 }, key), 500);
    assert.equal(stat({ [total]: 1000, durationSeconds: 0 }, key), null);
    assert.equal(stat({ [total]: 1000, durationSeconds: null }, key), null);
    assert.equal(stat({ [total]: null, durationSeconds: 120 }, key), null);
  }
});
