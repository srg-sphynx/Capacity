// Checks on the quick ride, played by stand-ins: one with good eyes, one asleep, one who hammers the button.
const quickTests = seeds => {
  const out = [], group = 'Quick ride', check = (name, ok, info = '') => out.push({ group, name, ok: !!ok, info: String(info) }), D = CAP.Save.data, keep = JSON.stringify(D.quick || null), Q = CAP.QUICK;
  const veteran = () => { D.quick = { best: 0, games: 9, people: 0, lift: 9, seen: { person: 1, mon: 1, chase: 1, eyes: 1, dark: 1 } }; };
  // wait: seconds this player needs to see what something is before pressing
  const good = wait => { let t = 0, was = null; return (g, dt) => { if (g.ev) { if (g.ev.t > .6 + wait) g.quick.num(g.aboard.filter(p => !p.walk).sort((a, b) => b.x - a.x).findIndex(p => p.shine) + 1); return; } if (g.phase !== 'open') { t = 0; return; } t += dt; const people = g.vis.some(v => v.type === 'human'), mon = g.vis.some(v => v.type === 'mon'); if (was !== people) { was = people; if (!people) t = 0; } if (!people && mon && t > wait) g.quick.press(); }; };
  const ride = (seed, play, cap = 900) => { const g = CAP.quick(seed); let t = 0, stuck = 0, last = g.stops; const seen = new Set(); while (g.phase !== 'end' && t < cap && g.lift < 9) { play(g, 1 / 60); CAP.Game.update(1 / 60); t += 1 / 60; seen.add(g.plan[0].type); if (g.ev) seen.add('dark'); stuck = g.stops === last ? stuck + 1 / 60 : 0; last = g.stops; if (stuck > 40) return { g, t, seen, stuck: 1 }; } return { g, t, seen }; };
  for (const s of seeds) {
    veteran(); const a = ride(s, good(.35)); check(`Seed ${s}: quick eyes never lose a heart`, !a.stuck && a.g.lift >= 9 && a.g.hearts === Q.hearts, `lift ${a.g.lift}, ${a.g.hearts} hearts, ${a.g.phase}, score ${a.g.score}, ${Math.round(a.t)} s`); check(`Seed ${s}: everything turns up`, ['person', 'mon', 'chase', 'eyes', 'group', 'dark', 'home'].every(k => a.seen.has(k)), [...a.seen].join(' '));
    veteran(); const b = ride(s, good(.85)); check(`Seed ${s}: ordinary eyes get through three lifts`, !b.stuck && b.g.lift > 3, `lift ${b.g.lift}, score ${b.g.score}, ${Math.round(b.t)} s`);
    veteran(); const c = ride(s, () => { }); check(`Seed ${s}: doing nothing loses`, c.g.phase === 'end' && c.g.hearts === 0 && c.t < 90, `${Math.round(c.t)} s, score ${c.g.score}`);
    veteran(); const d = ride(s, g => g.quick.press()); check(`Seed ${s}: hammering the button loses`, d.g.phase === 'end' && d.t < 90, `${Math.round(d.t)} s, score ${d.g.score}`);
    D.quick = undefined; const e = ride(s, good(1.6), 60); check(`Seed ${s}: a first ride waits for a slow learner`, e.g.lift > 1 && e.g.hearts >= 2, `lift ${e.g.lift}, ${e.g.hearts} hearts, ${Math.round(e.t)} s`);
  }
  D.quick = JSON.parse(keep) || undefined; CAP.Game.quit(); return out;
};
