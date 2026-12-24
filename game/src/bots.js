// Built-in deterministic reference bots.
// Bot interface: bid(state) -> integer bid, or null to pass.
// state: { botId, leg, orderIndex, ordersLeft, size, ceiling, cost, margin,
//          capacity, score, wins, opponentScore, history }

function clampBid(state, bid) {
  if (state.capacity < state.size || state.margin < 1) return null;
  return Math.min(state.ceiling, Math.max(state.cost + 1, Math.round(bid)));
}

const BOTS = [
  {
    id: "sprint", name: "Sprint", color: "#ffb020",
    blurb: "Bids cost+1 to win volume. Fills its 24 capacity fast, thin profit per order.",
    bid: (s) => clampBid(s, s.cost + 1),
  },
  {
    id: "marge", name: "Marge", color: "#ff5d8f",
    blurb: "Bids near the ceiling for margin. Wins rarely, earns a lot when she does.",
    bid: (s) => clampBid(s, s.cost + Math.ceil(s.margin * 0.8)),
  },
  {
    id: "taktik", name: "Taktik", color: "#37d67a",
    blurb: "Adapts to capacity vs orders left: picky early, spends down late.",
    bid(s) {
      if (s.capacity < s.size || s.margin < 1) return null;
      const pressure = s.capacity / Math.max(1, s.ordersLeft); // units it must shed per order
      const frac = pressure > 1.6 ? 0.15 : pressure > 0.9 ? 0.4 : 0.65;
      if (s.ordersLeft > 8 && s.margin / s.size < 1.2 && pressure < 1) return null;
      return clampBid(s, s.cost + Math.max(1, Math.ceil(s.margin * frac)));
    },
  },
  {
    id: "zufall", name: "Zufall-fix", color: "#9b8cff",
    blurb: "Seeded pseudo-random valid bid. Same seed, same bids — every time.",
    bid(s) {
      if (s.capacity < s.size || s.margin < 1) return null;
      const rng = mulberry32(hashSeed(`zufall:${s.leg}:${s.orderIndex}:${s.size}:${s.ceiling}`));
      return clampBid(s, s.cost + 1 + Math.floor(rng() * s.margin));
    },
  },
  {
    id: "value-v1", name: "ValueHunter v1", color: "#38b6ff",
    blurb: "Version X: bids 45% of the margin, takes almost every profitable order.",
    bid: (s) => clampBid(s, s.cost + Math.max(1, Math.ceil(s.margin * 0.45))),
  },
  {
    id: "value-v2", name: "ValueHunter v2", color: "#00e0c6",
    blurb: "Version Y: skips low margin-per-unit early, undercuts harder when capacity is scarce.",
    bid(s) {
      if (s.capacity < s.size || s.margin < 1) return null;
      const perUnit = s.margin / s.size;
      const late = s.ordersLeft <= 6;
      if (!late && perUnit < 1.6 && s.capacity > 8) return null; // save capacity for fat orders
      const frac = s.capacity <= 6 ? 0.25 : late ? 0.3 : 0.38;
      return clampBid(s, s.cost + Math.max(1, Math.ceil(s.margin * frac)));
    },
  },
];

const BOTS_BY_ID = Object.fromEntries(BOTS.map((b) => [b.id, b]));
