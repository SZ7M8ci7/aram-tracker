"use strict";

const state = { data: null, rawData: null, sourceFile: null, champions: [], dictionary: { version: null, items: {}, augments: {}, augmentEnglish: {} }, version: null, map: "mayhem", role: "all", query: "", filters: { minGames: "", minWinRate: "", from: "", to: "" }, expanded: null, tab: "champions", sort: "games", direction: "desc", matchSort: "playedAt", matchDirection: "desc", itemSort: "games", itemDirection: "desc", augmentSort: "games", augmentDirection: "desc", opponentSort: "games", opponentDirection: "desc", teammateSort: "games", teammateDirection: "desc" };
const $ = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const percent = (value) => `${Number(value || 0).toFixed(1)}%`;
const number = (value) => value == null || !Number.isFinite(Number(value)) ? "—" : Math.round(Number(value)).toLocaleString("ja-JP");
const decimal = (value) => value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(1);
const duration = (seconds) => seconds == null ? "—" : `${Math.floor(seconds / 60)}分 ${Math.round(seconds % 60)}秒`;
const matchTime = (value) => PlayaramCore.formatAbsoluteTime(value);
const notice = (message, type = "error") => { const node = $("playaramNotice"); node.className = message ? `notice ${type}` : "notice hidden"; node.textContent = message || ""; };
function championInfo(name) { return PlayaramCore.findChampion(name, state.champions); }
function championIcon(name, size = "") { const info = championInfo(name); if (!info?.id || !state.version) return `<span class="playaram-champion-fallback ${size}">${escapeHtml(name)}</span>`; return `<img class="playaram-champion-icon ${size}" src="https://ddragon.leagueoflegends.com/cdn/${state.version}/img/champion/${info.id}.png" alt="${escapeHtml(name)}" loading="lazy" />`; }
function displayChampion(name) { return championInfo(name)?.name || name || "不明"; }
function kdaRatio(row) { return row.avgDeaths ? (row.avgKills + row.avgAssists) / row.avgDeaths : (row.avgKills || row.avgAssists ? row.avgKills + row.avgAssists : null); }
function itemInfo(name) { return state.dictionary.items?.[name] || { ja: name, id: null }; }
function itemIcon(name, size = "") { const info = itemInfo(name); const label = info.ja || name; return info.id ? `<img class="item-icon ${size}" src="https://ddragon.leagueoflegends.com/cdn/${state.dictionary.version || "16.15.1"}/img/item/${info.id}.png" alt="${escapeHtml(label)}" title="${escapeHtml(label)}" loading="lazy" />` : `<span class="item-icon-fallback ${size}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"></span>`; }
function itemDisplay(name) { const info = itemInfo(name); return `${itemIcon(name, "tiny")}<span>${escapeHtml(info.ja || name)}</span>`; }
function augmentName(name) { return state.dictionary.augments?.[name] || `オーグメント「${name}」`; }
function augmentEnglish(name) { const ja = augmentName(name); return state.dictionary.augmentEnglish?.[ja] || name; }
function matchHref(gameId) { return `./playaram-match.html?gameId=${encodeURIComponent(gameId)}&source=upload`; }

function renderSummary() {
  const summary = state.data.summary;
  $("playaramTotal").textContent = summary.totalGames.toLocaleString();
  $("playaramWinRate").textContent = percent(summary.winRate);
  $("playaramWinLoss").textContent = `${summary.wins}勝 ${summary.losses}敗`;
  const profileName = state.data.profile?.riotId || state.data.profile?.name || "アップロードしたユーザー";
  $("activeProfile").textContent = profileName;
  $("playaramDataSource").textContent = `${profileName} のJSONを表示しています。`;
  $("championCountNote").textContent = `使用 ${summary.uniqueChampions} / 未使用 ${(state.data.unusedChampions || []).length}`;
}
function sortedChampionRows() {
  const query = state.query.trim().toLocaleLowerCase("ja");
  const rows = state.data.champions.filter((row) => displayChampion(row.champion).toLocaleLowerCase("ja").includes(query) || row.champion.toLocaleLowerCase().includes(query));
  const first = new Map(state.data.champions.map((row, index) => [row.champion, index]));
  const value = (row) => state.sort === "rank" ? first.get(row.champion) : state.sort === "champion" ? displayChampion(row.champion) : state.sort === "kdaRatio" ? kdaRatio(row) ?? -Infinity : row[state.sort] ?? -Infinity;
  return rows.sort((a, b) => { const av = value(a), bv = value(b); const result = typeof av === "string" ? av.localeCompare(bv, "ja") : av - bv; return (result || a.lastOrder - b.lastOrder) * (state.direction === "asc" ? 1 : -1); });
}
const matchKda = (match) => match.detailed ? `${match.kills} / ${match.deaths} / ${match.assists}` : "—";
const matchBuild = (match) => `<span class="build-icons">${(match.items || []).map((item) => itemIcon(item, "tiny")).join("")}</span>`;
function renderExpanded(row) {
  const matches = (state.data.matches || []).filter((match) => match.champion === row.champion);
  const content = matches.length ? matches.map((match) => `<a class="playaram-match-line ${match.victory ? "victory" : "defeat"}" href="${matchHref(match.gameId)}" target="_blank"><span class="result">${match.victory ? "WIN" : "LOSS"}</span><strong>${escapeHtml(matchTime(match.playedAt))}</strong><span>${escapeHtml(match.durationText || "—")}</span><span>${match.detailed ? matchKda(match) : "KDA —"}</span><span class="damage-cell">${match.damageDealt == null ? "—" : `${number(match.damageDealt)} dmg`}${matchBuild(match)}</span><span class="match-link">Overview →</span></a>`).join("") : `<div class="expand-loading">このキャラの試合がありません。</div>`;
  return `<tr class="playaram-expand-row"><td colspan="17"><div class="playaram-expand-shell"><div class="playaram-expand-heading"><span>${escapeHtml(displayChampion(row.champion))} の試合一覧</span><small>${matches.length}試合</small></div>${content}</div></td></tr>`;
}
const matchStat = (match, key) => {
  switch (key) {
    case "kills": case "deaths": case "assists": case "kdaRatio":
      return match.detailed ? match[key] : null;
    case "dpm": case "gpm": {
      const total = key === "dpm" ? match.damageDealt : match.gold;
      return Number.isFinite(total) && Number.isFinite(match.durationSeconds) && match.durationSeconds > 0
        ? total * 60 / match.durationSeconds : null;
    }
    default: return match[key];
  }
};

function renderMatches() {
  const matches = state.data?.matches || [];
  const championNames = new Map([...new Set(matches.map((match) => match.champion))].map((name) => [name, displayChampion(name)]));
  const order = state.matchDirection === "asc" ? 1 : -1;
  const value = (match) => {
    switch (state.matchSort) {
      case "playedAt": return Date.parse(match.playedAt);
      case "champion": return championNames.get(match.champion);
      case "victory": return Number(match.victory);
      case "items": return (match.items || []).map((item) => itemInfo(item).ja || item).join(" / ") || null;
      default: return matchStat(match, state.matchSort);
    }
  };
  const missing = (v) => v == null || (typeof v === "number" && !Number.isFinite(v));
  const rows = matches.map((match) => ({ match, key: value(match) })).sort((a, b) => {
    const am = missing(a.key), bm = missing(b.key);
    if (am !== bm) return am ? 1 : -1;
    const difference = am ? 0 : typeof a.key === "string" ? a.key.localeCompare(b.key, "ja") : a.key - b.key;
    return difference * order || Date.parse(b.match.playedAt) - Date.parse(a.match.playedAt) || a.match.order - b.match.order;
  });
  for (const button of $("matchesTab").querySelectorAll("[data-match-sort]")) {
    const header = button.closest("th");
    if (button.dataset.matchSort === state.matchSort) header.setAttribute("aria-sort", order === 1 ? "ascending" : "descending");
    else header.removeAttribute("aria-sort");
  }
  $("playaramMatchCount").textContent = `${number(matches.length)}試合`;
  const icons = new Map();
  $("playaramMatchRows").innerHTML = rows.map(({ match }) => {
    if (!icons.has(match.champion)) icons.set(match.champion, championIcon(match.champion, "small"));
    return `<tr><td>${escapeHtml(matchTime(match.playedAt))}</td><td><div class="playaram-champion-cell">${icons.get(match.champion)}<strong>${escapeHtml(championNames.get(match.champion))}</strong></div></td><td><strong class="${match.victory ? "wins" : "losses"}">${match.victory ? "WIN" : "LOSS"}</strong></td><td>${escapeHtml(match.durationText || "—")}</td>${["kills", "deaths", "assists", "kdaRatio", "damageDealt", "dpm", "gold", "gpm"].map((key) =>
      `<td>${(key === "kdaRatio" ? decimal : number)(matchStat(match, key))}</td>`).join("")}<td>${match.items?.length ? matchBuild(match) : "—"}</td><td><a class="match-link" href="${matchHref(match.gameId)}" target="_blank">Overview →</a></td></tr>`;
  }).join("") || '<tr><td colspan="14" class="empty">該当する試合がありません。</td></tr>';
}
function renderChampions() {
  const rows = sortedChampionRows();
  document.querySelectorAll(".playaram-table th[data-sort]").forEach((header) => { header.classList.toggle("active-sort", header.dataset.sort === state.sort); header.dataset.direction = header.dataset.sort === state.sort ? state.direction : ""; });
  $("playaramChampionRows").innerHTML = rows.length ? rows.map((row, index) => { const expanded = state.expanded === row.champion; const wrClass = row.winRate >= 55 ? "high" : row.winRate < 45 ? "low" : "mid"; return `<tr class="playaram-champion-row${expanded ? " expanded" : ""}" data-champion="${escapeHtml(row.champion)}" tabindex="0" aria-expanded="${expanded}"><td class="rank">${index + 1}</td><td><div class="playaram-champion-cell">${championIcon(row.champion)}<div><strong>${escapeHtml(displayChampion(row.champion))}</strong><small>${escapeHtml(row.champion)}</small></div><span class="expand-mark">⌄</span></div></td><td><strong>${row.games}</strong></td><td>${percent(row.usageRate)}</td><td><span class="wins">${row.wins}</span></td><td><span class="losses">${row.losses}</span></td><td><span class="winrate ${wrClass}">${percent(row.winRate)}</span></td><td>${decimal(row.avgKills)}</td><td>${decimal(row.avgDeaths)}</td><td>${decimal(row.avgAssists)}</td><td>${decimal(kdaRatio(row))}</td><td>${row.avgDamageDealt == null ? "—" : number(row.avgDamageDealt)}</td><td>${row.avgDpm == null ? "—" : number(row.avgDpm)}</td><td>${row.avgGold == null ? "—" : number(row.avgGold)}</td><td>${row.avgGpm == null ? "—" : number(row.avgGpm)}</td><td>${duration(row.avgDurationSeconds)}</td><td class="muted">${escapeHtml(matchTime(row.lastPlayed))}</td></tr>${expanded ? renderExpanded(row) : ""}`; }).join("") : `<tr><td colspan="17" class="empty">該当するキャラクターがありません。</td></tr>`;
}
function sortedItems() { const rows = [...(state.data.items || [])]; const value = (row) => state.itemSort === "item" ? (itemInfo(row.item).ja || row.item) : row[state.itemSort] ?? -Infinity; return rows.sort((a, b) => { const av = value(a), bv = value(b); const result = typeof av === "string" ? av.localeCompare(bv, "ja") : av - bv; return (result || a.item.localeCompare(b.item)) * (state.itemDirection === "asc" ? 1 : -1); }); }
function renderItems() { document.querySelectorAll("[data-item-sort]").forEach((h) => { h.classList.toggle("active-sort", h.dataset.itemSort === state.itemSort); }); $("playaramItemRows").innerHTML = sortedItems().map((row) => { const info = itemInfo(row.item); return `<tr><td><div class="item-name-cell">${itemIcon(row.item)}<span>${escapeHtml(info.ja || row.item)}<small>${escapeHtml(info.en || info.ja || row.item)}</small></span></div></td><td>${row.games}</td><td>${percent(row.purchaseRate)}</td><td><span class="wins">${row.wins}W</span> <span class="losses">${row.games - row.wins}L</span></td><td><span class="winrate ${row.winRate >= 50 ? "high" : "low"}">${percent(row.winRate)}</span></td><td>${decimal(row.avgKdaRatio)}</td></tr>`; }).join("") || `<tr><td colspan="6" class="empty">アイテムデータがありません。</td></tr>`; }
function sortedAugments() { const rows = [...(state.data.augments || [])]; const value = (row) => state.augmentSort === "augment" ? augmentName(row.augment) : row[state.augmentSort] ?? -Infinity; return rows.sort((a, b) => { const av = value(a), bv = value(b); const result = typeof av === "string" ? av.localeCompare(bv, "ja") : av - bv; return (result || a.augment.localeCompare(b.augment)) * (state.augmentDirection === "asc" ? 1 : -1); }); }
function renderAugments() { document.querySelectorAll("[data-augment-sort]").forEach((h) => { h.classList.toggle("active-sort", h.dataset.augmentSort === state.augmentSort); }); $("playaramAugmentRows").innerHTML = sortedAugments().map((row) => `<tr><td><div class="augment-name-cell"><span class="augment-mark" aria-hidden="true"></span><span><strong>${escapeHtml(augmentName(row.augment))}</strong><small>${escapeHtml(augmentEnglish(row.augment))}</small></span></div></td><td>${row.games}</td><td>${percent(row.acquisitionRate)}</td><td><span class="wins">${row.wins}W</span> <span class="losses">${row.games - row.wins}L</span></td><td><span class="winrate ${row.winRate >= 50 ? "high" : "low"}">${percent(row.winRate)}</span></td><td>${decimal(row.avgKdaRatio)}</td></tr>`).join("") || `<tr><td colspan="6" class="empty">オーグメントデータがありません。</td></tr>`; }
function sortedOpponents() { const rows = [...(state.data.opponents || [])]; const value = (row) => state.opponentSort === "champion" ? displayChampion(row.champion) : row[state.opponentSort] ?? -Infinity; return rows.sort((a, b) => { const av = value(a), bv = value(b); const result = typeof av === "string" ? av.localeCompare(bv, "ja") : av - bv; return (result || displayChampion(a.champion).localeCompare(displayChampion(b.champion), "ja")) * (state.opponentDirection === "asc" ? 1 : -1); }); }
function renderOpponents() { document.querySelectorAll("[data-opponent-sort]").forEach((h) => { h.classList.toggle("active-sort", h.dataset.opponentSort === state.opponentSort); h.dataset.direction = h.dataset.opponentSort === state.opponentSort ? state.opponentDirection : ""; }); $("playaramOpponentRows").innerHTML = sortedOpponents().map((row) => `<tr><td><div class="playaram-champion-cell">${championIcon(row.champion, "small")}<div><strong>${escapeHtml(displayChampion(row.champion))}</strong><small>${escapeHtml(row.champion)}</small></div></div></td><td><strong>${row.games}</strong></td><td><span class="wins">${row.wins}W</span> <span class="losses">${row.losses}L</span></td><td><span class="winrate ${row.winRate >= 50 ? "high" : "low"}">${percent(row.winRate)}</span></td></tr>`).join("") || `<tr><td colspan="4" class="empty">対戦相手のキャラクターデータがありません。</td></tr>`; }
function renderUnused() { $("unusedChampions").innerHTML = (state.data.unusedChampions || []).map((champion) => `<div class="unused-card">${championIcon(champion.id, "small")}<span>${escapeHtml(champion.name)}</span></div>`).join("") || `<p class="empty">全キャラを使用済みです。</p>`; }
function sortedTeammates() { const rows = [...(state.data.teammates || [])]; const value = (row) => state.teammateSort === "name" ? row.name : row[state.teammateSort] ?? -Infinity; return rows.sort((a, b) => { const av = value(a), bv = value(b); const result = typeof av === "string" ? av.localeCompare(bv, "ja") : av - bv; return (result || a.name.localeCompare(b.name)) * (state.teammateDirection === "asc" ? 1 : -1); }); }
function renderTeammates() { $("playaramTeammates").innerHTML = sortedTeammates().map((row) => `<tr><td>${escapeHtml(row.name)}</td><td>${row.games}</td><td><span class="wins">${row.wins}W</span> <span class="losses">${row.losses}L</span></td><td><span class="winrate ${row.winRate >= 50 ? "high" : "low"}">${percent(row.winRate)}</span></td></tr>`).join("") || `<tr><td colspan="4" class="empty">10試合以上一緒にプレイしたユーザーはいません。</td></tr>`; }
function renderRecent() { const matches = state.data.matches || []; $("playaramRecent").innerHTML = matches.slice(0, 30).map((match) => `<a class="playaram-recent-card ${match.victory ? "victory" : "defeat"}" href="${matchHref(match.gameId)}" target="_blank">${championIcon(match.champion, "small")}<div><strong>${escapeHtml(displayChampion(match.champion))}</strong><small>${escapeHtml(matchTime(match.playedAt))} · ${escapeHtml(match.durationText || "—")}</small></div><span>${match.detailed ? `${match.kills}/${match.deaths}/${match.assists}` : "—"}</span><b>${match.victory ? "WIN" : "LOSS"}</b></a>`).join("") || `<p class="empty">試合がありません。</p>`; }
function renderChart() {
  const canvas = $("winRateChart"), empty = $("chartEmpty"), matches = [...(state.data.matches || [])].sort((a, b) => Date.parse(a.playedAt) - Date.parse(b.playedAt));
  const ctx = canvas.getContext("2d"), width = canvas.clientWidth || 800, height = 240, ratio = window.devicePixelRatio || 1; canvas.width = width * ratio; canvas.height = height * ratio; ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, width, height);
  if (!matches.length) { canvas.classList.add("hidden"); empty.classList.remove("hidden"); $("chartCurrentRate").textContent = "—"; $("chartRollingRate").textContent = "—"; return; } canvas.classList.remove("hidden"); empty.classList.add("hidden");
  const series = PlayaramCore.calculateWinRateSeries(matches, 100); const points = series.map((point, index) => ({ ...point, date: matchTime(matches[index].playedAt).slice(0, 10) })); const current = points.at(-1); $("chartCurrentRate").textContent = percent(current.cumulativeRate); $("chartRollingRate").textContent = current.movingRate == null ? "—" : percent(current.movingRate);
  const rates = points.flatMap((point) => point.movingRate == null ? [point.cumulativeRate] : [point.cumulativeRate, point.movingRate]); const observedMin = Math.min(...rates, 50), observedMax = Math.max(...rates, 50); const yMin = Math.max(0, Math.floor((observedMin - 4) / 5) * 5), yMax = Math.min(100, Math.ceil((observedMax + 4) / 5) * 5); const pad = { l: 42, r: 18, t: 15, b: 28 }, innerW = width - pad.l - pad.r, innerH = height - pad.t - pad.b;
  ctx.font = "10px sans-serif"; for (let value = yMin; value <= yMax; value += 5) { const y = pad.t + innerH * (1 - (value - yMin) / Math.max(1, yMax - yMin)); ctx.strokeStyle = value === 50 ? "rgba(215,173,91,.48)" : "rgba(140,155,180,.16)"; ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(width - pad.r, y); ctx.stroke(); ctx.fillStyle = value === 50 ? "#d7ad5b" : "#91a0b8"; ctx.fillText(`${value}%`, 6, y + 3); }
  const xAt = (index) => pad.l + (points.length === 1 ? innerW / 2 : innerW * index / (points.length - 1)); const yAt = (rate) => pad.t + innerH * (1 - (rate - yMin) / Math.max(1, yMax - yMin)); const coords = points.map((point, index) => [xAt(index), yAt(point.cumulativeRate)]); const gradient = ctx.createLinearGradient(0, pad.t, 0, height - pad.b); gradient.addColorStop(0, "rgba(82,217,208,.22)"); gradient.addColorStop(1, "rgba(82,217,208,0)"); ctx.beginPath(); coords.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.lineTo(coords.at(-1)[0], height - pad.b); ctx.lineTo(coords[0][0], height - pad.b); ctx.closePath(); ctx.fillStyle = gradient; ctx.fill(); ctx.beginPath(); coords.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.strokeStyle = "#52d9d0"; ctx.lineWidth = 2; ctx.stroke(); const last = coords.at(-1); ctx.fillStyle = "#52d9d0"; ctx.beginPath(); ctx.arc(last[0], last[1], 4, 0, Math.PI * 2); ctx.fill(); const movingCoords = points.map((point, index) => point.movingRate == null ? null : [xAt(index), yAt(point.movingRate)]).filter(Boolean); if (movingCoords.length) { ctx.beginPath(); movingCoords.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.strokeStyle = "#d7ad5b"; ctx.lineWidth = 2.5; ctx.stroke(); const movingLast = movingCoords.at(-1); ctx.fillStyle = "#d7ad5b"; ctx.beginPath(); ctx.arc(movingLast[0], movingLast[1], 4, 0, Math.PI * 2); ctx.fill(); } ctx.fillStyle = "#91a0b8"; ctx.fillText(points[0].date, pad.l, height - 8); ctx.fillText(points.at(-1).date, Math.max(pad.l, width - pad.r - 70), height - 8);
}
function renderClassRadar() {
  $("classRadarPanel").classList.remove("hidden");
  if (!state.wikiClasses) { $("classRadarStatus").textContent = "分類データを読み込めませんでした。ページを再読み込みしてください。"; return; }
  const stats = PlayaramRadar.aggregate(state.data.matches || [], state.wikiClasses, state.champions);
  $("classRadar").innerHTML = PlayaramRadar.svg(stats);
  $("classRadarStatus").textContent = !stats.total ? "対象の試合がありません。" : stats.unknown ? `分類表に未掲載の${stats.unknown}試合は各軸に加算していません。` : "";
}
async function load() { if (!state.rawData) return; state.data = PlayaramCore.buildStatsFromData(state.rawData, { map: state.map, role: state.role, ...state.filters }, { champions: Object.fromEntries(state.champions.map((champion) => [champion.id, champion])) }); state.expanded = null; $("emptyState").classList.add("hidden"); $("dataContent").classList.remove("hidden"); $("compactSummary").classList.remove("hidden"); renderSummary(); renderChampions(); if (state.tab === "matches") renderMatches(); renderItems(); renderAugments(); renderOpponents(); renderUnused(); renderTeammates(); renderRecent(); renderChart(); renderClassRadar(); notice(""); }
async function uploadJson(file) {
  if (!file) return;
  const generation = ++uploadGeneration;
  notice(`${file.name} を読み込んでいます…`, "info");
  const data = PlayaramCore.validateData(JSON.parse(await file.text()));
  await assetsReady;
  if (generation !== uploadGeneration) return;
  state.sourceFile = file; state.rawData = data;
  await load();
  notice(`${state.data.profile?.riotId || state.data.profile?.name || file.name} を表示しました。`, "success");
}
async function loadAssets() { const [championsResponse, metaResponse, dictionaryResponse] = await Promise.all([fetch("./data/champions.json"), fetch("./data/champions.meta.json"), fetch("./data/playaram-dictionary.json")]); if (![championsResponse, metaResponse, dictionaryResponse].every((response) => response.ok)) throw new Error("表示用辞書を読み込めませんでした。"); const champions = await championsResponse.json(), meta = await metaResponse.json(); state.champions = Object.values(champions || {}); state.version = meta.version; state.dictionary = await dictionaryResponse.json(); }
async function openUploadedMatch(link) {
  const detailWindow = window.open("about:blank", "_blank");
  try {
    const gameId = new URL(link.href).searchParams.get("gameId");
    notice("試合詳細を準備しています…", "info");
    const payload = PlayaramCore.getMatchFromData(state.rawData, gameId);
    if (!payload) throw new Error("試合詳細を読み込めませんでした。");
    // 別タブのsessionStorageへ直接渡す。24時間キャッシュの容量とは競合しない。
    const target = detailWindow || window;
    target.sessionStorage.setItem("playaram-match-current", JSON.stringify(payload));
    target.location.href = link.href;
    notice("");
  } catch (error) {
    detailWindow?.close();
    throw error;
  }
}
function collectFilters() { state.filters = { minGames: $("minGames").value, minWinRate: $("minWinRate").value, from: $("fromDate").value, to: $("toDate").value }; }

$("mapFilter").addEventListener("change", async (event) => { state.map = event.target.value; try { await load(); } catch (error) { notice(error.message); } });
$("roleFilter").addEventListener("change", async (event) => { state.role = event.target.value; try { await load(); } catch (error) { notice(error.message); } });
$("jsonUpload").addEventListener("change", async (event) => { try { await uploadJson(event.target.files?.[0]); } catch (error) { notice(error.message); } finally { event.target.value = ""; } });
$("filterForm").addEventListener("submit", async (event) => { event.preventDefault(); collectFilters(); try { await load(); } catch (error) { notice(error.message); } });
$("resetFilters").addEventListener("click", async () => { ["minGames", "minWinRate", "fromDate", "toDate"].forEach((id) => { $(id).value = ""; }); state.role = "all"; $("roleFilter").value = "all"; collectFilters(); try { await load(); } catch (error) { notice(error.message); } });
$("playaramSearch").addEventListener("input", (event) => { state.query = event.target.value; renderChampions(); });
$("championTab").querySelector("thead").addEventListener("click", (event) => { const h = event.target.closest("th[data-sort]"); if (!h) return; state.direction = state.sort === h.dataset.sort && state.direction === "desc" ? "asc" : "desc"; state.sort = h.dataset.sort; renderChampions(); });
$("matchesTab").querySelector("thead").addEventListener("click", (event) => {
  const button = event.target.closest("[data-match-sort]");
  if (!button) return;
  const key = button.dataset.matchSort;
  state.matchDirection = state.matchSort === key ? (state.matchDirection === "desc" ? "asc" : "desc") : (["champion", "items"].includes(key) ? "asc" : "desc");
  state.matchSort = key;
  renderMatches();
});
$("playaramItemRows").closest("table").querySelector("thead").addEventListener("click", (event) => { const h = event.target.closest("th[data-item-sort]"); if (!h) return; state.itemDirection = state.itemSort === h.dataset.itemSort && state.itemDirection === "desc" ? "asc" : "desc"; state.itemSort = h.dataset.itemSort; renderItems(); });
$("playaramAugmentRows").closest("table").querySelector("thead").addEventListener("click", (event) => { const h = event.target.closest("th[data-augment-sort]"); if (!h) return; state.augmentDirection = state.augmentSort === h.dataset.augmentSort && state.augmentDirection === "desc" ? "asc" : "desc"; state.augmentSort = h.dataset.augmentSort; renderAugments(); });
$("playaramOpponentRows").closest("table").querySelector("thead").addEventListener("click", (event) => { const h = event.target.closest("th[data-opponent-sort]"); if (!h) return; state.opponentDirection = state.opponentSort === h.dataset.opponentSort && state.opponentDirection === "desc" ? "asc" : "desc"; state.opponentSort = h.dataset.opponentSort; renderOpponents(); });
$("playaramTeammates").closest("table").querySelector("thead").addEventListener("click", (event) => { const h = event.target.closest("th[data-teammate-sort]"); if (!h) return; state.teammateDirection = state.teammateSort === h.dataset.teammateSort && state.teammateDirection === "desc" ? "asc" : "desc"; state.teammateSort = h.dataset.teammateSort; renderTeammates(); });
$("playaramChampionRows").addEventListener("click", (event) => { if (event.target.closest("a")) return; const row = event.target.closest("tr.playaram-champion-row"); if (!row) return; state.expanded = state.expanded === row.dataset.champion ? null : row.dataset.champion; renderChampions(); });
$("playaramChampionRows").addEventListener("keydown", (event) => { if (event.key !== "Enter" && event.key !== " ") return; const row = event.target.closest("tr.playaram-champion-row"); if (!row) return; event.preventDefault(); state.expanded = state.expanded === row.dataset.champion ? null : row.dataset.champion; renderChampions(); });
document.addEventListener("click", (event) => { const link = event.target.closest('a[href*="playaram-match.html"]'); if (!link || !state.rawData) return; event.preventDefault(); openUploadedMatch(link).catch((error) => notice(error.message)); });
document.querySelectorAll(".tab-button").forEach((button) => button.addEventListener("click", () => { state.tab = button.dataset.tab; document.querySelectorAll(".tab-button").forEach((b) => { const active = b === button; b.classList.toggle("active", active); b.setAttribute("aria-selected", String(active)); }); for (const [tab, panel] of Object.entries({ champions: "championTab", matches: "matchesTab", items: "itemTab", augments: "augmentTab", opponents: "opponentTab" })) { $(panel).hidden = state.tab !== tab; $(panel).classList.toggle("active", state.tab === tab); } $("playaramSearch").hidden = state.tab === "matches"; if (state.tab === "matches" && state.data) renderMatches(); }));
window.addEventListener("resize", () => { if (state.data) renderChart(); });
let uploadGeneration = 0;
document.addEventListener("dragover", (event) => {
  if (Array.from(event.dataTransfer?.types || []).includes("Files")) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }
});
document.addEventListener("drop", async (event) => {
  const files = Array.from(event.dataTransfer?.files || []);
  if (!files.length) return;
  event.preventDefault();
  if (files.length !== 1 || !/\.json$/i.test(files[0].name)) { notice("戦績JSONファイルを1つドロップしてください。"); return; }
  try { await uploadJson(files[0]); } catch (error) { notice(error.message); }
});
const assetsReady = Promise.all([loadAssets(), fetch("./data/wiki-champion-classes.json?v=20261020-1").then(response => { if (!response.ok) throw new Error("Class data unavailable"); return response.json(); }).then(data => { state.wikiClasses = data.groups; }).catch(() => { state.wikiClasses = null; })]);
async function initialize() {
  const source = PlayaramRemote.parseSource(location.search);
  if (!source) return;
  $("sharedSource").classList.remove("hidden");
  $("sharedSource").appendChild($("classRadarPanel"));
  $("emptyState").classList.add("hidden");
  $("sharedDriveLink").href = source.viewUrl;
  const endpoint = window.PlayaramConfig?.gasEndpoint;
  const select = $("remoteFile"), button = $("remoteLoad"), status = $("sharedInstructions");
  const params = { sourceId: source.id, kind: source.kind };
  const reader = PlayaramCache.createReader({ endpoint, params, request: PlayaramRemote.request, validate: PlayaramCore.validateData });
  async function listFiles() {
    const previous = select.value;
    select.disabled = button.disabled = true;
    status.textContent = "ファイル一覧を取得しています…";
    select.replaceChildren(new Option("一覧を取得中…", ""));
    try {
      const result = await PlayaramRemote.request(endpoint, { ...params, action: "list" });
      if (!Array.isArray(result.files)) throw new Error("ファイル一覧の形式が不正です。");
      select.replaceChildren(...result.files.map(file => new Option(file.name, file.id)));
      if (result.files.some(file => file.id === previous)) select.value = previous;
      select.disabled = button.disabled = !result.files.length;
      status.textContent = result.files.length ? "" : "読み込めるJSONがありません。";
    } catch (error) {
      select.replaceChildren(new Option("一覧を取得できませんでした", ""));
      status.textContent = `${error.message} ページを再読み込みしてお試しください。`;
    }
  }
  async function readFile() {
    const id = select.value, name = select.selectedOptions[0]?.textContent;
    if (!id) return;
    button.disabled = select.disabled = true;
    const generation = ++uploadGeneration;
    status.textContent = `${name} を読み込んでいます…`;
    try {
      const result = await reader.read(id);
      const data = result.data;
      await assetsReady;
      if (generation !== uploadGeneration) { status.textContent = "ローカルファイルの表示を優先しました。"; return; }
      state.rawData = data; state.sourceFile = null;
      await load();
      status.textContent = "";
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = select.disabled = false; }
  }
  button.addEventListener("click", () => readFile());
  await listFiles();
}
assetsReady.catch((error) => notice(error.message));
initialize().catch((error) => notice(error.message));
