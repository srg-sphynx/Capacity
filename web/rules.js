// What the browser changes about the full game: nothing to weigh, fewer words, and no line that gives the answer away.
{
  const M = CAP.MODES, T = CAP.CLUES; delete T.weight; delete CAP.CHARMS.weight;
  for (const m of Object.values(M)) { m.clues = m.clues.filter(k => k !== 'weight'); m.limit = 1e9; }
  Object.assign(M.first, { clues: ['mirror', 'eyes'], aid: 2, rule: 'Everything the full game does, slowly.' }); M.endless.clues = ['mirror', 'eyes'];
  M.rush.rule = 'Three seconds between stops, and the lift holds 12 people. No fakes tonight.'; T.mirror.text = 'A fake is missing from the mirror, or monstrous.'; T.pulse.text = 'A fake has none.'; T.colour.text = 'A fake changes what it wears.'; T.eyes.text = 'A fake’s eyes turn black.';
  CAP.FRONT = ['first', 'night', 'grave', 'endless']; // the shifts shown first
  // Advice only comes once the same thing has waited a while, and never about who is who. Everything else is behind the Hint button
  let same = '', since = 0; CAP.tip = (c, g) => { const now = CAP.Game.time, k = c ? c.t : ''; if (k !== same) { same = k; since = now; } return c && !(g.turn && c.a !== 'main') && now - since > 7 ? c : null; };
}
