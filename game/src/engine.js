// BotArena engine: deterministic sealed-bid delivery duels.
// Rules: 30 orders, size 1-5, ceiling 8-28, each bot 24 capacity,
// cost 3/unit, valid bid = integer > cost, <= ceiling, capacity enough.
// Lowest valid bid wins; equal bids -> fixed seat priority (seat 0).
// Winner spends capacity, earns bid - cost. Same orders played twice
// with seats swapped; higher combined score wins, equal is a draw.

const ORDERS_PER_LEG = 30;
const START_CAPACITY = 24;
const COST_PER_UNIT = 3;

function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seedNumber) {
  let a = seedNumber >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeOrders(seed) {
  const rng = mulberry32(hashSeed("orders:" + seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_LEG; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const cost = size * COST_PER_UNIT;
    // Ceiling 8..28, usually above cost so bidding matters, sometimes a trap.
    const spread = Math.max(2, 27 - cost);
    let ceiling = cost + 1 + Math.floor(rng() * spread);
    if (rng() < 0.08) ceiling = Math.max(8, cost - 1); // unprofitable trap order
    ceiling = Math.min(28, Math.max(8, ceiling));
    orders.push({ index: i, size, ceiling, cost });
  }
  return orders;
}

function validBid(bid, order, capacity) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && capacity >= order.size;
}

function botState(botId, leg, order, mine, theirs, history) {
  return Object.freeze({
    botId,
    leg,
    orderIndex: order.index,
    ordersLeft: ORDERS_PER_LEG - order.index,
    size: order.size,
    ceiling: order.ceiling,
    cost: order.cost,
    margin: order.ceiling - order.cost,
    capacity: mine.capacity,
    score: mine.score,
    wins: mine.wins,
    opponentScore: theirs.score,
    history: history.slice(),
  });
}

// Play one leg. seatBots[0] holds tie priority this leg.
function playLeg(seed, orders, seatBots, leg) {
  const state = seatBots.map(() => ({ capacity: START_CAPACITY, score: 0, wins: 0 }));
  const rows = [];
  for (const order of orders) {
    const bids = seatBots.map((bot, seat) => {
      const raw = bot.bid(botState(bot.id, leg, order, state[seat], state[1 - seat], rows));
      return raw === null || raw === undefined ? null : Math.trunc(raw);
    });
    const ok = bids.map((b, seat) => validBid(b, order, state[seat].capacity));
    let winner = -1;
    if (ok[0] && ok[1]) winner = bids[0] <= bids[1] ? 0 : 1; // tie -> seat 0 priority
    else if (ok[0]) winner = 0;
    else if (ok[1]) winner = 1;
    let reason;
    if (winner === -1) reason = "No valid bid — order goes to nobody.";
    else if (ok[0] && ok[1] && bids[0] === bids[1])
      reason = `Equal bids ${bids[0]} — seat priority gives it to ${seatBots[winner].name}.`;
    else if (ok[0] && ok[1])
      reason = `${seatBots[winner].name} bid lower (${bids[winner]} < ${bids[1 - winner]}).`;
    else reason = `Only ${seatBots[winner].name} placed a valid bid.`;
    if (winner >= 0) {
      state[winner].capacity -= order.size;
      state[winner].score += bids[winner] - order.cost;
      state[winner].wins += 1;
    }
    rows.push({
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bids, valid: ok, winnerSeat: winner,
      winnerId: winner >= 0 ? seatBots[winner].id : null,
      capacityAfter: state.map((s) => s.capacity),
      scoreAfter: state.map((s) => s.score),
      reason,
    });
  }
  return { leg, seatIds: seatBots.map((b) => b.id), rows, final: state };
}

// Full duel: leg 1 A in seat 0, leg 2 seats swapped (B gets tie priority).
function playDuel(seed, botA, botB) {
  const orders = makeOrders(seed);
  const leg1 = playLeg(seed, orders, [botA, botB], 1);
  const leg2 = playLeg(seed, orders, [botB, botA], 2);
  const totalA = leg1.final[0].score + leg2.final[1].score;
  const totalB = leg1.final[1].score + leg2.final[0].score;
  const log = {
    game: "BotArena", version: 1, seed: String(seed),
    botA: botA.id, botB: botB.id, orders,
    legs: [leg1, leg2], totalA, totalB,
    winnerId: totalA === totalB ? null : totalA > totalB ? botA.id : botB.id,
  };
  log.hash = duelHash(log);
  return log;
}

function duelHash(log) {
  const core = JSON.stringify([log.seed, log.botA, log.botB, log.orders,
    log.legs.map((l) => l.rows.map((r) => [r.bids, r.winnerSeat, r.scoreAfter]))]);
  let h1 = hashSeed(core), h2 = hashSeed(core.split("").reverse().join(""));
  return (h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0")).slice(0, 12);
}

function verifyLog(log, botsById) {
  const a = botsById[log.botA], b = botsById[log.botB];
  if (!a || !b) return { ok: false, why: "Unknown bot id in log." };
  const again = playDuel(log.seed, a, b);
  return again.hash === log.hash
    ? { ok: true, why: "Recomputed from seed — hash matches, log is exact." }
    : { ok: false, why: `Hash mismatch: log ${log.hash} vs recomputed ${again.hash}.` };
}
