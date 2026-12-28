// Who rides, what hunts them, and how hard each shift is.
{
  const SKIN = [[214, 176, 150], [196, 152, 124], [168, 122, 92], [132, 92, 68], [226, 190, 168], [104, 72, 54]], HAIR = ['#1d1613', '#2f2018', '#54381f', '#7a5a34', '#8c8478', '#3a1c14'];
  CAP.ACC = { red: '#ad3126', green: '#3d7d4a', blue: '#3b66a6', mustard: '#c99a2c', violet: '#73508c', white: '#ddd8c8' };
  const N = { m: 'Abel Bruno Casper Dov Emil Franz Goran Hugo Ivo Jonas Kofi Luca Marek Nils Otto Pavel Ravi Sami Tomas Viktor'.split(' '), f: 'Ada Beatriz Carla Dagny Edith Farah Greta Hana Ines Junko Kaya Lena Mirela Noor Olga Petra Rosa Selma Tilda Yara'.split(' '), dog: ['Biscuit', 'Captain', 'Moth', 'Pepper'] };
  // g: m/f/x  w: weight range  item: the coloured thing they wear, used as a memory clue
  CAP.ROLES = [
    { id: 'clerk', label: 'the clerk', g: 'm', w: [70, 88], item: 'tie', d: { top: '#4a4f5c', bot: '#353945', tie: 'tie', shirt: '#d8d2c2', prop: 'case' }, say: ['I only stayed late to finish.', 'My phone says it is still 3:12.'] },
    { id: 'nurse', label: 'the nurse', g: 'f', w: [54, 70], item: 'scarf', perk: 'Clears one real person at every stop.', d: { top: '#d9e2dd', bot: '#d9e2dd', low: 'skirt', legs: 'bare', hat: 'nurse', hair: 'bun', tie: 'scarf' }, say: ['Stand still. I will check your pulse.', 'Ward six was empty. All the beds were warm.'] },
    { id: 'engineer', label: 'the engineer', g: 'x', w: [72, 92], item: 'scarf', perk: 'Makes brakes and jammed doors easier.', d: { top: '#b9682a', bot: '#3a4250', hat: 'hard', hatC: '#d8b23a', tie: 'scarf' }, say: ['If the cable goes, hit the brake in the green.', 'This shaft is deeper than the drawings.'] },
    { id: 'guard', label: 'the guard', g: 'm', w: [84, 99], item: 'tie', perk: 'Will stop one monster for you.', d: { top: '#26304a', bot: '#1d2233', hat: 'cap', hatC: '#1d2233', tie: 'tie', shirt: '#9fb0c4', badge: 1 }, say: ['Anything gets in, I go first.', 'I locked that door. I know I locked it.'] },
    { id: 'child', label: 'the child', g: 'x', w: [22, 34], item: 'scarf', perk: 'Points at the fake. Always right.', d: { h: 1.18, hs: 1.24, top: '#4f7a8c', bot: '#2f3a44', tie: 'scarf', prop: 'bear' }, say: ['Bear says to look at everybody.', 'Bear is good at this.'] },
    { id: 'dog', label: 'the dog', g: 'dog', w: [18, 30], item: 'collar', perk: 'Growls at the fake. Always right.', d: { dog: true, h: .85, top: '#7a5a38' }, say: ['(wags its tail)', '(leans against your leg)'] },
    { id: 'blind', label: 'the blind man', g: 'm', w: [64, 80], item: 'scarf', perk: 'Speaks up when something has no footsteps.', d: { top: '#5a4c3c', bot: '#3a332b', low: 'coat', tie: 'scarf', prop: 'cane', hair: 'short', hairC: '#9a948a' }, f: { glasses: 2, old: 1 }, say: ['Every person has footsteps. Remember that.', 'Listen to the feet, not the voice.'] },
    { id: 'priest', label: 'the priest', g: 'm', w: [66, 84], item: 'sash', perk: 'The eyes shine longer in the dark.', d: { top: '#19191c', bot: '#19191c', low: 'coat', tie: 'sash' }, f: { old: 1, beard: '#8a8680' }, say: ['When it goes dark, turn round. Look for the eyes.', 'I have stopped asking who built this place.'] },
    { id: 'cook', label: 'the cook', g: 'm', w: [86, 99], item: 'apron', d: { top: '#cfc9ba', bot: '#4a4a4e', tie: 'apron', hat: 'pill', hatC: '#e2ddd0' }, f: { beard: '#2f2018' }, say: ['Something kept ordering for the thirteenth floor.', 'I left the gas on. Good.'] },
    { id: 'widow', label: 'the widow', g: 'f', w: [50, 64], item: 'flowers', d: { top: '#1d1a20', bot: '#1d1a20', low: 'gown', hat: 'beret', hatC: '#141217', hair: 'bun', prop: 'flowers' }, f: { old: 1, sad: 1 }, say: ['He said he would meet me in the lobby.', 'Do not close it on my account.'] },
    { id: 'student', label: 'the student', g: 'f', w: [48, 62], item: 'bow', d: { top: '#e0dccf', bot: '#2e3b57', low: 'skirt', legs: 'bare', hair: 'bob', tie: 'bow' }, say: ['We were playing hide and seek. In March.', 'Nobody came to find me.'] },
    { id: 'tenant', label: 'the tenant', g: 'm', w: [70, 90], item: 'scarf', d: { top: '#6b2f3a', bot: '#8a8474', low: 'coat', tex: 'plaid', tie: 'scarf' }, f: { tired: 1 }, say: ['I came out to complain about the noise.', 'My flat has one more room than yesterday.'] },
    { id: 'pianist', label: 'the pianist', g: 'f', w: [52, 66], item: 'sash', d: { top: '#2f4d4a', bot: '#2f4d4a', low: 'gown', sleeve: 'bare', hair: 'long', tie: 'sash' }, say: ['The lift is playing it in the wrong key.', 'That tune goes flat when something is wrong.'] },
    { id: 'courier', label: 'the courier', g: 'x', w: [62, 78], item: 'scarf', d: { top: '#3d5b3c', bot: '#5b5140', hat: 'cap', hatC: '#3d5b3c', tie: 'scarf', prop: 'case', propC: '#a8834c' }, say: ['Parcel for floor zero. There is no floor zero.', 'It is ticking less than it was.'] },
    { id: 'doctor', label: 'the doctor', g: 'f', w: [56, 72], item: 'scarf', d: { top: '#d8dbd6', bot: '#4c5560', low: 'coat', hair: 'bun', tie: 'scarf' }, f: { glasses: 1 }, say: ['One of my patients walked out. Backwards.', 'Do not touch anyone who feels cold.'] },
    { id: 'cleaner', label: 'the cleaner', g: 'x', w: [60, 80], item: 'apron', d: { top: '#56718a', bot: '#3b4a58', tie: 'apron', prop: 'mop' }, f: { old: 1 }, say: ['I mop it up. It is back by morning.', 'You want to know what is in the ceiling? No.'] },
    { id: 'bride', label: 'the bride', g: 'f', w: [50, 66], item: 'flowers', d: { top: '#dcd6c8', bot: '#dcd6c8', low: 'gown', sleeve: 'bare', hair: 'long', prop: 'flowers' }, f: { sad: 1 }, say: ['Are there guests on your floor?', 'Everyone at my table had the same face.'] },
    { id: 'old', label: 'the old man', g: 'm', w: [58, 74], item: 'fedora', d: { h: 1.62, top: '#8c8068', bot: '#4b4538', low: 'coat', hat: 'fedora', hatC: '#5d5140', prop: 'cane', hairC: '#b8b2a6' }, f: { old: 1 }, say: ['I rode this in 1961. Same music.', 'Your porter has not aged a day.'] },
    { id: 'tourist', label: 'the tourist', g: 'm', w: [74, 94], item: 'scarf', d: { top: '#a2694a', bot: '#a59a7c', tex: 'plaid', tie: 'scarf', hat: 'beret', hatC: '#7a4a34' }, f: { glasses: 1 }, say: ['It was a very cheap hotel.', 'I took photographs. I am not in them.'] },
    { id: 'singer', label: 'the singer', g: 'f', w: [54, 70], item: 'scarf', d: { top: '#8a2a3c', bot: '#8a2a3c', low: 'gown', sleeve: 'bare', hair: 'bob', tie: 'scarf' }, say: ['I forgot the last verse. So did the audience.', 'Hum with me. It helps.'] },
  ];
  CAP.ITEM = { tie: 'tie', scarf: 'scarf', bow: 'bow tie', apron: 'apron', sash: 'sash', collar: 'collar', flowers: 'flowers', fedora: 'hat band' };
  let uid = 1;
  CAP.makePerson = (r, used, forceId) => {
    let pool = CAP.ROLES.filter(q => !used.has(q.id)); if (!pool.length) { used.clear(); pool = CAP.ROLES; } const R = forceId ? CAP.ROLES.find(q => q.id === forceId) : r.pick(pool); used.add(R.id);
    const g = R.g === 'x' ? r.pick(['m', 'f']) : R.g, acc = r.pick(Object.keys(CAP.ACC)), sk = r.pick(SKIN), fem = g === 'f';
    const d = { h: fem ? r.range(1.58, 1.72) : r.range(1.68, 1.84), fem, hair: fem ? r.pick(['bob', 'long', 'bun']) : 'short', hairC: r.pick(HAIR), seed: r() * 9, accent: CAP.ACC[acc], ...R.d, face: { kind: 'n', skin: sk, seed: r.int(1, 40), fem, ...R.f } };
    if (R.f && R.f.old && !R.d.hairC) d.hairC = '#a39c90';
    return { kind: 'person', id: uid++, role: R.id, name: r.pick(N[g]), label: R.label, perk: R.perk, item: R.item, acc, acc0: acc, kg: r.int(...R.w), bpm: r.int(62, 104), d, say: R.say, mimic: false, tells: {}, t: r() * 9, x: 0, z: 0, rot: 0 };
  };

  // The five tests. A fake fails at least one of tonight's tests. A real person never fails any.
  CAP.CLUES = {
    weight: { name: 'Weight', icon: 'scalemass.fill', text: 'Real people weigh 18 to 99 kg.', bad: 'Nobody weighs that.', hint: 'Check the weights.' },
    mirror: { name: 'Mirror', icon: 'person.crop.rectangle', text: 'Real people show up in the mirror. A fake is missing, or monstrous.', bad: 'The mirror is wrong.', hint: 'Look in the mirror.' },
    pulse: { name: 'Pulse', icon: 'waveform.path.ecg', text: 'Real people have a pulse.', bad: 'No pulse.', hint: 'Check for a pulse.' },
    colour: { name: 'Colour', icon: 'paintpalette.fill', text: 'Real people do not change what they wear.', bad: 'The colour has changed.', hint: 'Check what they had on when they boarded.' },
    eyes: { name: 'Eyes', icon: 'eye.fill', text: 'Real eyes never turn black.', bad: 'The eyes turned black.', hint: 'Watch the eyes for a moment.' },
  };
  CAP.GROUND = [
    ['People walk straight in.', 'Let them. You can hear their footsteps.'],
    ['Monsters look wrong, or stop and ask.', 'Shut the doors before they reach you.'],
    ['A red lamp means a fake is aboard.', 'One passenger only looks human. Test them, then throw them out.'],
    ['A fake only strikes behind your back.', 'Turning round is always safe. The lift waits while you look.'],
  ];
  // what to do about each thing at the doors
  CAP.DOOR = {
    bent: 'Her neck is broken. Not a person. Shut the doors.', many: 'Too many heads. Shut the doors.', smiler: 'Look at that smile. Not a person. Shut the doors.', runner: 'It is fast. Shut the doors now.', crawler: 'Something is on the ceiling. Shut the doors.', long: 'Far too tall. Shut the doors.', backward: 'She walks backwards. Shut the doors.', still: 'It moves each time the lights flicker. Shut the doors.',
    caller: 'A voice, but no footsteps. Nobody is there. Shut the doors.', drowned: 'Something is moving under the water. Shut the doors.', returned: 'You left them behind. They are not a person now. Shut the doors.', turner: 'It stopped to ask. People walk straight in. Shut the doors.', tall: 'It does not fit the building. Shut the doors.', portrait: 'That is a painted face. Shut the doors.', waver: 'Its hand is down. Shut the doors now.', porter: 'He is not staff. Shut the doors.', false: 'The counter jumped to 1. This is not the street. Shut the doors.',
  };
  // one thing in your pocket. need: how it is earned
  CAP.CHARMS = {
    none: { name: 'Nothing', text: 'Empty pockets.', need: () => true, how: '' },
    wedge: { name: 'Iron wedge', text: 'The first time something jams the doors, it takes half the effort.', need: d => d.stats.rides >= 1, how: 'Finish any ride' },
    candle: { name: 'Church candle', text: 'One more hint each ride.', need: d => d.stats.dark >= 4, how: 'See out 4 blackouts' },
    bell: { name: 'Desk bell', text: 'Rings twice a ride when something at the doors only looks human.', need: d => d.stats.turner >= 3, how: 'Shut out 3 Convincing' },
    weight: { name: 'Lead weight', text: 'The lift carries 150 kg more.', need: d => d.stats.saved >= 30, how: 'Save 30 people' },
    photo: { name: 'Staff photograph', text: 'Every fake fails one more test.', need: d => d.stats.purged >= 5, how: 'Throw out 5 fakes' },
    salt: { name: 'Line of salt', text: 'The first thing to get in goes straight back out.', need: d => !!d.won.night, how: 'Finish Night shift' },
  };
  // clues: tonight's tests. tells: how many of them each fake fails. feed: seconds behind your back before it strikes. wait: seconds the lift waits while you look.
  // aid: 3 points at the answer, 2 explains, 1 leaves it to you. alarm: the red lamp works. out, fakes, breaks: what the shift contains.
  const base = { tells: 1, clues: ['weight', 'mirror', 'pulse', 'colour', 'eyes'], feed: 36, wait: 12, hints: 3, aid: 2, alarm: true, bite: 2, jam: 9, margin: 1.9, speed: 1, ride: 6.4, limit: 900, lamp: 1, torch: 0, no: [], themes: ['hotel', 'office', 'school', 'ward', 'mall', 'service', 'archive', 'flood', 'wrong'], events: [] };
  const M = CAP.MODES = {
    first: { ...base, name: 'First night', tag: 'Start here', rule: 'Learn the job. The lift tells you what to do, one thing at a time.', top: 40, lesson: true, aid: 3, hints: 99, clues: ['weight', 'mirror'], tells: 2, feed: 60, wait: 999, bite: 1, jam: 7, margin: 2.8, speed: .84, ride: 6.8, grace: 1, script: ['human', 'bent', 'human', 'mimic', 'human', 'turner', 'human', 'chase', 'human', 'many', 'mimic', 'late', 'human'], deck: { human: 6, bent: 1, mimic: 2, turner: 1, chase: 1, many: 1, late: 1 }, level: 1 },
    night: { ...base, name: 'Night shift', tag: 'The full job', rule: 'Monsters outside, fakes inside, and a lift that sometimes breaks.', top: 72, clues: ['weight', 'mirror', 'pulse', 'colour'], bite: 1, hints: 5, deck: { human: 4, group: 1, chase: 2, turner: 2, mimic: 4, late: 1, bent: 1, many: 1, smiler: 1, long: 1, waver: 1, crawler: 1, false: 1 }, events: ['brake', 'phone', 'dark', 'pry'], level: 2 },
    liar: { ...base, name: "Liar's lift", tag: 'Only fakes', rule: 'Nothing waits outside. Everyone who boards looks human, and some are lying.', top: 60, feed: 30, no: ['dog', 'child'], deck: { human: 7, group: 2, mimic: 6, double: 2 }, events: ['stow', 'dark'], level: 2 },
    bulbs: { ...base, name: 'Dead bulbs', tag: 'Only monsters, in the dark', rule: 'The halls are dark. Listen for footsteps and trust your torch. No fakes tonight.', top: 54, lamp: .05, torch: 1.5, margin: 2.2, deck: { human: 5, late: 1, chase: 2, crawler: 2, bent: 1, many: 1, smiler: 1, long: 1, still: 1, tall: 1, caller: 1, drowned: 1 }, level: 3 },
    faces: { ...base, name: 'Familiar faces', tag: 'Who walks, who asks', rule: 'Everything at the doors looks human. People walk in. Monsters stop and ask.', top: 58, bite: 1, deck: { human: 8, group: 1, turner: 8, late: 1 }, level: 2 },
    rush: { ...base, name: 'Rush hour', tag: 'Fast doors, full lift', rule: 'Three seconds between stops. The lift holds 12 people or 900 kg. No fakes tonight.', top: 88, ride: 3, margin: 1.7, speed: 1.1, deck: { human: 6, group: 5, chase: 5, late: 3, many: 2, runner: 2 }, level: 3 },
    broken: { ...base, name: 'Out of order', tag: 'Only repairs', rule: 'Something breaks between every floor. Follow the big button. No fakes tonight.', top: 48, every: true, ride: 5.2, deck: { human: 7, group: 2, bent: 2, many: 1 }, events: ['brake', 'hatch', 'pry'], level: 3 },
    child: { ...base, name: 'Last child', tag: 'Protect one child', rule: 'Get the child to floor 1. The child always points at the fake.', top: 66, vip: 'child', clues: ['mirror', 'pulse', 'eyes'], feed: 24, no: ['dog'], deck: { human: 5, mimic: 5, chase: 3, bent: 1, many: 1, tall: 1, portrait: 1 }, events: ['dark'], level: 3 },
    rules: { ...base, name: 'House rules', tag: 'One test at a time', rule: 'Every three floors the lift names one test. Fakes fail that test and no other.', top: 80, rules: true, feed: 32, deck: { human: 7, group: 1, mimic: 7, bent: 1, chase: 2, turner: 1 }, events: ['phone'], level: 3 },
    grave: { ...base, name: 'Graveyard shift', tag: 'Everything, and no lamp', rule: 'The red lamp is broken. When the count drops, a fake is aboard.', top: 100, alarm: false, aid: 1, hints: 2, feed: 26, wait: 7, bite: 3, jam: 13, margin: 1.4, speed: 1.2, ride: 5.4, no: ['dog', 'child'], deck: { human: 8, group: 2, chase: 3, turner: 3, tall: 1, portrait: 1, waver: 1, mimic: 5, crawler: 2, late: 2, bent: 1, many: 1, smiler: 1, backward: 1, long: 1, still: 1, caller: 1, double: 1, porter: 1, drowned: 1, returned: 1, false: 1 }, events: ['brake', 'hatch', 'dark', 'pry', 'stow', 'brake', 'hatch', 'phone'], level: 4 },
    endless: { ...base, name: 'Bottomless', tag: 'How deep can you get?', rule: 'No floor 1. A safe landing every ten stops, and one more test after each.', top: 0, endless: true, clues: ['weight', 'mirror'], deck: { human: 4, group: 1, chase: 1, mimic: 2 }, level: 3 },
    daily: { ...base, name: "Tonight's shift", tag: 'Same ride for everyone', rule: 'A new Night shift every day. Everyone gets the same one, with no charms.', top: 72, daily: true, bite: 1, clues: ['weight', 'mirror', 'pulse', 'colour'], level: 2 },
  };
  M.daily.deck = M.night.deck; M.daily.events = M.night.events;
  const FAKES = ['mimic', 'double'], PEOPLE = ['human', 'group', 'late', 'empty']; CAP.isOut = k => !FAKES.includes(k) && !PEOPLE.includes(k);
  for (const m of Object.values(M)) { const d = Object.keys(m.deck); m.out = m.endless || d.some(CAP.isOut); m.fakes = d.some(k => FAKES.includes(k)); m.breaks = m.endless || m.events.some(e => ['brake', 'hatch', 'pry'].includes(e)); m.blurb = m.rule; }
  CAP.LEVELS = ['', 'Gentle', 'Normal', 'Hard', 'Brutal'];

  CAP.NOTES = {
    bent: ['The Bent', 'Her neck stopped working years ago. She has not noticed.', 'Shut the doors early. She never hurries.'],
    many: ['The Many', 'Four people went into one jacket.', 'Quicker than it looks. Do not count the heads.'],
    smiler: ['The Smiler', 'Quite normal at the far end of the hall. The smile grows as he does.', 'Watch the mouth, not the suit.'],
    runner: ['The Runner', 'Always behind somebody who is worth saving.', 'Wait for the count to go up, then shut the doors at once.'],
    crawler: ['The Ceiling', 'It follows people who only look forward.', 'Look above the person, not at them.'],
    long: ['The Long One', 'It has to stoop to fit in the building.', 'Long steps. Shut the doors before it bends down.'],
    backward: ['The Backward Girl', 'She walks to you without ever facing you.', 'Nobody walks backwards into a lift. Shut the doors.'],
    still: ['The Still One', 'A shop dummy. It only moves when the lights flicker.', 'Every flicker brings it closer.'],
    caller: ['The Caller', '"Hold the door!" from an empty hall.', 'No footsteps means no person.'],
    drowned: ['The Drowned', 'The baths look empty. The water is moving.', 'Follow the ripples.'],
    returned: ['The Returned', 'Somebody you left behind. They found another way down.', 'You know the face. It is not them any more.'],
    turner: ['The Convincing', 'It looks like a person until the doors begin to close.', 'No footsteps, and it stops to ask. Real people walk straight in.'],
    tall: ['The Lintel', 'You have never seen its face. It does not fit through any door in the building.', 'The lights die behind it. Shut the doors before the last one goes.'],
    portrait: ['The Likeness', 'Somebody painted it from memory. It got out of the frame.', 'It glides in from the side. Let the person in, then shut the doors.'],
    waver: ['The Waver', 'It only wants somebody to wave back.', 'Hand up, wait. Hand down, shut the doors.'],
    porter: ['The Porter', 'He used to run this lift. He is getting closer to his old job.', 'Never stay on his floor. Shut the doors.'],
    false: ['The False Lobby', 'It says floor 1. It is lit like floor 1.', 'The counter jumped. Shut the doors before anyone gets off.'],
    rider: ['The Rider', 'It lives on the roof and it wants the hatch open.', 'Hold when it pulls. Rest when it stops.'],
    mimic: ['The Lodger', 'A fake. It boards like anyone else, and the lamp turns red.', 'It fails at least one test. Look at each passenger until you find it.'],
    double: ['The Double', 'A fake with the same face as someone already aboard.', 'Two passengers look alike. Test both.'],
    stow: ['The Thirteenth', 'A fake that never came through the doors.', 'Find the passenger who never boarded.'],
  };
}
