
const $ = (s, el = document) => el.querySelector(s);
const params = new URLSearchParams(location.search);
const state = {
  tab: params.get("shot") || "arena",
  aId: params.get("a") || "taktik",
  bId: params.get("b") || "value-v2",
  seed: params.get("seed") || "arena-42",
  step: Number(params.get("step") ?? 17), // flat step 0..60 across both legs
  playing: false,
  timer: null,
};
let log = playDuel(state.seed, BOTS_BY_ID[state.aId], BOTS_BY_ID[state.bId]);

function botOptions(sel) {
  return BOTS.map((b) => `<option value="${b.id}"${b.id === sel ? " selected" : ""}>${b.name}</option>`).join("");
}
function flatRows() {
  return log.legs.flatMap((leg) =>
    leg.rows.map((r) => ({ ...r, seatIds: leg.seatIds })));
}
function rowAt(step) { return flatRows()[Math.max(0, Math.min(59, step - 1))]; }

function botCard(bot, seat, row, totalSoFar) {
  const bid = row ? row.bids[seat] : null;
  const cap = row ? row.capacityAfter[seat] : START_CAPACITY;
  const score = row ? row.scoreAfter[seat] : 0;
  const won = row && row.winnerSeat === seat;
  return `<div class="botcard${won ? " win" : ""}" style="border-top:6px solid ${bot.color}">
    <h2 style="color:${bot.color}">${bot.name}</h2><div class="blurb">${bot.blurb}</div>
    <div class="bigscore">${score}</div><div>points this leg · duel total ${totalSoFar}</div>
    <div class="bid">${bid === null ? "PASS" : "bid " + bid}${row && !row.valid[seat] && bid !== null ? " (invalid)" : ""}${won ? " 🏆 wins order" : ""}</div>
    <div>capacity left <b>${cap}</b> / ${START_CAPACITY}</div>
    <div class="capbar"><i style="width:${(cap / START_CAPACITY) * 100}%"></i></div></div>`;
}

function duelView(mode) {
  const rows = flatRows();
  const step = Math.max(0, Math.min(60, state.step));
  const row = step ? rows[step - 1] : null;
  const leg = row ? row.leg : 1;
  const seatBots = leg === 1 ? [BOTS_BY_ID[state.aId], BOTS_BY_ID[state.bId]]
                             : [BOTS_BY_ID[state.bId], BOTS_BY_ID[state.aId]];
  const doneA = leg === 2 ? log.legs[0].final[0].score : 0;
  const doneB = leg === 2 ? log.legs[0].final[1].score : 0;
  const totalSeat = [doneA, doneB];
  if (leg === 2) totalSeat.reverse();
  if (row) { totalSeat[0] += row.scoreAfter[0]; totalSeat[1] += row.scoreAfter[1]; }
  const order = row || { index: 0, size: log.orders[0].size, ceiling: log.orders[0].ceiling, cost: log.orders[0].cost };
  const tableRows = rows.slice(Math.max(0, step - 7), step + 3).map((r) => {
    const flat = (r.leg - 1) * 30 + r.index + 1;
    const names = r.seatIds.map((id) => BOTS_BY_ID[id].name);
    return `<tr class="${flat === step ? "cur" : flat < step ? "done" : ""}">
      <td>L${r.leg} #${r.index + 1}</td><td>${r.size} units</td><td>≤ ${r.ceiling}</td>
      <td>${names[0]}: ${r.bids[0] ?? "pass"}</td><td>${names[1]}: ${r.bids[1] ?? "pass"}</td>
      <td>${r.winnerId ? BOTS_BY_ID[r.winnerId].name : "nobody"}</td>
      <td>${r.capacityAfter.join(" / ")}</td><td>${r.scoreAfter.join(" / ")}</td></tr>`;
  }).join("");
  return `
  <div class="controls">
    <div><label>Bot A</label><select id="selA">${botOptions(state.aId)}</select></div>
    <div><label>Bot B</label><select id="selB">${botOptions(state.bId)}</select></div>
    <div><label>Seed</label><input id="seedIn" value="${state.seed}" size="12"></div>
    <button class="act" id="newDuel">▶ New duel</button>
    <button class="ghost" id="back">⏮ Step back</button>
    <button class="ghost" id="playPause">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
    <button class="ghost" id="fwd">Step forward ⏭</button>
    <div><label>Order ${step} / 60 · leg ${leg} (seats ${leg === 2 ? "swapped" : "as chosen"})</label>
    <input type="range" id="scrub" min="0" max="60" value="${step}"></div>
  </div>
  <div class="vs">
    ${botCard(seatBots[0], 0, row, totalSeat[0])}
    <div class="ordercard"><div>DELIVERY ORDER</div>
      <div class="num">#${order.index + 1}</div>
      <div><b>${order.size}</b> capacity units</div>
      <div>price ceiling <b>${order.ceiling}</b> pts</div>
      <div>cost <b>${order.cost}</b> pts (3/unit)</div>
      <div style="margin-top:10px" class="pill">seed ${log.seed}</div>
      <div style="margin-top:6px" class="pill">hash ${log.hash}</div>
      <div style="margin-top:10px">${step === 60
        ? (log.winnerId ? `🏆 ${BOTS_BY_ID[log.winnerId].name} wins ${log.totalA}–${log.totalB}` : `Draw ${log.totalA}–${log.totalB}`)
        : `running total ${totalSeat[0]} – ${totalSeat[1]}`}</div>
    </div>
    ${botCard(seatBots[1], 1, row, totalSeat[1])}
  </div>
  <div class="reason${row && row.winnerSeat >= 0 ? "" : " none"}">${row ? `Why: ${row.reason}` : "Press Play or Step forward — both hidden bids are revealed per order."}</div>
  <table><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Seat 0 bid (tie priority)</th><th>Seat 1 bid</th><th>Winner</th><th>Capacity</th><th>Score</th></tr>${tableRows}</table>
  ${mode === "replay" ? `<p>Replay is recomputed from the seed alone: seed <b>${log.seed}</b>, duel-log hash <b>${log.hash}</b>. ${verifyLog(log, BOTS_BY_ID).why}</p>` : ""}`;
}

function leagueView() {
  const seeds = Array.from({ length: 20 }, (_, i) => "league-" + (i + 1));
  const rows = roundRobin(BOTS, seeds);
  return `<h3>🏆 Round-robin leaderboard — every pair, both seat orders, 20 seeds each (${rows[0].played} duels per bot)</h3>
  <table><tr><th>#</th><th>Bot</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th><th>League points (3/1/0)</th><th>Average score</th></tr>
  ${rows.map((r, i) => `<tr class="${i === 0 ? "cur" : ""}"><td>${i + 1}</td>
    <td style="color:${r.color};font-weight:800">${i === 0 ? "👑 " : ""}${r.name}</td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
    <td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td></tr>`).join("")}</table>
  <p>Deterministic: rerun any seed from the Arena tab and the duel log hash proves the result.</p>`;
}

function compareView() {
  const x = BOTS_BY_ID["value-v1"], y = BOTS_BY_ID["value-v2"];
  const opps = [BOTS_BY_ID.sprint, BOTS_BY_ID.marge, BOTS_BY_ID.taktik];
  const seeds = Array.from({ length: 12 }, (_, i) => "cmp-" + (i + 1));
  const c = compareVersions(x, y, opps, seeds);
  return `<h3>⇄ Version comparison — ${x.name} (X) vs ${y.name} (Y), same 3 opponents, same 12 seeds</h3>
  <table><tr><th>Opponent</th><th>X score</th><th>Y score</th><th>Difference (Y−X)</th><th>Opp vs X</th><th>Opp vs Y</th></tr>
  ${c.rows.map((r) => `<tr><td>${r.opponent}</td><td>${r.scoreX}</td><td>${r.scoreY}</td>
    <td class="${r.diff >= 0 ? "diffpos" : "diffneg"}">${r.diff >= 0 ? "+" : ""}${r.diff}</td>
    <td>${r.oppVsX}</td><td>${r.oppVsY}</td></tr>`).join("")}
  <tr class="cur"><td>Total</td><td>${c.totalX}</td><td>${c.totalY}</td>
    <td class="${c.diff >= 0 ? "diffpos" : "diffneg"}">${c.diff >= 0 ? "+" : ""}${c.diff}</td>
    <td colspan="2">duel wins X ${c.winsX} · Y ${c.winsY}</td></tr></table>
  <h3>Orders where the result changed (${c.changed.length})</h3>
  <table><tr><th>Opponent</th><th>Seed</th><th>Leg / order</th><th>Size</th><th>Ceiling</th><th>X bid</th><th>Y bid</th><th>Now won by</th></tr>
  ${c.changed.slice(0, 12).map((r) => `<tr><td>${r.opponent}</td><td>${r.seed}</td><td>L${r.leg} #${r.order}</td>
    <td>${r.size}</td><td>${r.ceiling}</td><td>${r.xBid ?? "pass"}</td><td>${r.yBid ?? "pass"}</td>
    <td>${r.yWon ? "Y (" + y.name + ")" : "X (" + x.name + ")"}</td></tr>`).join("")}</table>`;
}

function devView() {
  return `<div class="grid2"><div>
  <h3>{ } Bot interface</h3>
  <p>A bot is a JavaScript function that receives the visible state and returns an integer bid, or <code>null</code> to pass. A bid is valid only above cost (3/unit), at or below the ceiling, with capacity to spare.</p>
  <pre>const myBot = {
  id: "my-bot", name: "MyBot",
  bid(state) {
    // state: { orderIndex, ordersLeft, size, ceiling,
    //          cost, margin, capacity, score, history }
    if (state.capacity &lt; state.size) return null;
    return state.cost + 2; // undercut, keep 2 pts profit
  }
};</pre>
  <p>Add it to <code>game/src/bots.js</code> BOTS list and it appears in every screen. Bots must be deterministic: derive any randomness from the seed, like Zufall-fix.</p>
  </div><div>
  <h3>⇅ Duel log JSON export / import</h3>
  <p>Current duel: seed <b>${log.seed}</b> · hash <b>${log.hash}</b> · ${BOTS_BY_ID[log.botA].name} ${log.totalA}–${log.totalB} ${BOTS_BY_ID[log.botB].name}</p>
  <textarea id="logJson">${JSON.stringify(log)}</textarea>
  <p><button class="act" id="exportBtn">⬇ Export JSON</button>
     <button class="ghost" id="importBtn">⬆ Import &amp; verify</button>
     <span id="importMsg"></span></p>
  </div></div>`;
}

function render() {
  $("#headSeed").textContent = log.seed;
  $("#headHash").textContent = log.hash;
  document.querySelectorAll("#tabs button").forEach((b) =>
    b.classList.toggle("on", b.dataset.tab === state.tab));
  for (const t of ["arena", "replay", "league", "compare", "dev"])
    $("#tab-" + t).hidden = t !== state.tab;
  if (state.tab === "arena") $("#tab-arena").innerHTML = duelView("arena");
  if (state.tab === "replay") $("#tab-replay").innerHTML = duelView("replay");
  if (state.tab === "league") $("#tab-league").innerHTML = leagueView();
  if (state.tab === "compare") $("#tab-compare").innerHTML = compareView();
  if (state.tab === "dev") $("#tab-dev").innerHTML = devView();
  wire();
}

function setStep(n) { state.step = Math.max(0, Math.min(60, n)); render(); }
function stopPlay() { state.playing = false; clearInterval(state.timer); }

function wire() {
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  on("#newDuel", "click", () => {
    stopPlay();
    state.aId = $("#selA").value; state.bId = $("#selB").value;
    state.seed = $("#seedIn").value.trim() || "arena-42";
    log = playDuel(state.seed, BOTS_BY_ID[state.aId], BOTS_BY_ID[state.bId]);
    setStep(0);
  });
  on("#fwd", "click", () => setStep(state.step + 1));
  on("#back", "click", () => setStep(state.step - 1));
  on("#scrub", "input", (e) => setStep(Number(e.target.value)));
  on("#playPause", "click", () => {
    if (state.playing) { stopPlay(); render(); return; }
    if (state.step >= 60) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      if (state.step >= 60) { stopPlay(); render(); return; }
      setStep(state.step + 1);
    }, 650);
    render();
  });
  on("#exportBtn", "click", () => {
    const blob = new Blob([JSON.stringify(log, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `botarena-${log.seed}-${log.hash}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  });
  on("#importBtn", "click", () => {
    try {
      const parsed = JSON.parse($("#logJson").value);
      const v = verifyLog(parsed, BOTS_BY_ID);
      $("#importMsg").textContent = v.ok ? " ✅ " + v.why : " ❌ " + v.why;
      if (v.ok) { log = parsed; state.aId = log.botA; state.bId = log.botB; state.seed = log.seed; }
    } catch (e) { $("#importMsg").textContent = " ❌ Not valid JSON: " + e.message; }
  });
}

document.querySelectorAll("#tabs button").forEach((b) =>
  b.addEventListener("click", () => { stopPlay(); state.tab = b.dataset.tab; render(); }));
document.addEventListener("keydown", (e) => {
  if (state.tab !== "arena" && state.tab !== "replay") return;
  if (e.key === "ArrowRight") setStep(state.step + 1);
  if (e.key === "ArrowLeft") setStep(state.step - 1);
});
render();
