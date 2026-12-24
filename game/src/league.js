// Round-robin leaderboard and version comparison, both pure functions
// of the deterministic engine: same seeds in, same tables out.

// Every pair, both seat orders (playDuel already swaps seats across its
// two legs; here each pair also meets as A-vs-B and B-vs-A), over seeds.
function roundRobin(bots, seeds) {
  const table = new Map(bots.map((b) => [b.id, {
    id: b.id, name: b.name, color: b.color,
    played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0,
  }]));
  for (let i = 0; i < bots.length; i++) {
    for (let j = 0; j < bots.length; j++) {
      if (i === j) continue;
      for (const seed of seeds) {
        const log = playDuel(seed, bots[i], bots[j]);
        const a = table.get(bots[i].id), b = table.get(bots[j].id);
        a.played++; b.played++;
        a.scoreSum += log.totalA; b.scoreSum += log.totalB;
        if (log.winnerId === null) { a.draws++; b.draws++; a.points += 1; b.points += 1; }
        else if (log.winnerId === bots[i].id) { a.wins++; b.losses++; a.points += 3; }
        else { b.wins++; a.losses++; b.points += 3; }
      }
    }
  }
  return [...table.values()]
    .map((r) => ({ ...r, avgScore: r.played ? r.scoreSum / r.played : 0 }))
    .sort((x, y) => y.points - x.points || y.avgScore - x.avgScore || x.name.localeCompare(y.name));
}

// Version X and Y against the same opponents on the same seeds.
// Returns per-opponent totals plus every order whose winner changed.
function compareVersions(botX, botY, opponents, seeds) {
  const rows = [];
  const changed = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, draws = 0;
  for (const opp of opponents) {
    let sx = 0, sy = 0, soX = 0, soY = 0;
    for (const seed of seeds) {
      const lx = playDuel(seed, botX, opp);
      const ly = playDuel(seed, botY, opp);
      sx += lx.totalA; sy += ly.totalA; soX += lx.totalB; soY += ly.totalB;
      for (let leg = 0; leg < 2; leg++) {
        for (let k = 0; k < lx.legs[leg].rows.length; k++) {
          const rx = lx.legs[leg].rows[k], ry = ly.legs[leg].rows[k];
          // Normalise: did the version bot (not the opponent) win this order?
          const xWon = rx.winnerId === botX.id, yWon = ry.winnerId === botY.id;
          if (xWon !== yWon) changed.push({
            opponent: opp.name, seed: String(seed), leg: leg + 1, order: k + 1,
            size: rx.size, ceiling: rx.ceiling,
            xBid: rx.bids[leg === 0 ? 0 : 1], yBid: ry.bids[leg === 0 ? 0 : 1],
            xWon, yWon,
          });
        }
      }
    }
    rows.push({ opponent: opp.name, scoreX: sx, scoreY: sy, oppVsX: soX, oppVsY: soY, diff: sy - sx });
    totalX += sx; totalY += sy;
  }
  for (const opp of opponents) for (const seed of seeds) {
    const lx = playDuel(seed, botX, opp), ly = playDuel(seed, botY, opp);
    if (lx.totalA > lx.totalB) winsX++; else if (lx.totalA === lx.totalB) draws++;
    if (ly.totalA > ly.totalB) winsY++;
  }
  return { rows, changed, totalX, totalY, diff: totalY - totalX, winsX, winsY, draws };
}
