// What the browser changes about the full game: nothing to weigh, fewer words, and no line that gives the answer away.
{
  const M = CAP.MODES, T = CAP.CLUES; delete T.weight; delete CAP.CHARMS.weight;
  for (const m of Object.values(M)) { m.clues = m.clues.filter(k => k !== 'weight'); m.limit = 1e9; }
  Object.assign(M.first, { clues: ['mirror', 'eyes'], aid: 2, rule: 'Everything the full game does, slowly.' }); M.endless.clues = ['mirror', 'eyes'];
  M.rush.rule = 'Three seconds between stops, and the lift holds 12 people. No fakes tonight.'; T.mirror.text = 'A fake is missing from the mirror, or monstrous.'; T.pulse.text = 'A fake has none.'; T.colour.text = 'A fake changes what it wears.'; T.eyes.text = 'A fake’s eyes turn black.';
  CAP.FRONT = ['first', 'night', 'grave', 'endless']; // the shifts shown first
  // Say how things work, never who is who. First night says a little more for its first few stops
  CAP.tip = (c, g) => !c ? null : g.jam || g.ev || g.over || c.a === 'turn' ? c : g.turn ? null : g.mode.lesson && g.stopsDone < 4 ? c : null;
}
