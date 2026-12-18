// deck.js — the four suits, the card pool, and deck building for Lantern Duel.
//
// Every suit is told apart by colour AND shape, so a hand reads at thumbnail
// size and for colour-blind players: Lantern is an amber circle, Tea a teal
// triangle, Kite a rose diamond, Drum a violet square. The glyph is drawn as
// inline SVG by render.js from the `shape` key below.

export const SUITS = {
  lantern: { name: 'Lantern', color: '#ffb020', deep: '#8a5200', shape: 'circle',   tag: 'burn bright' },
  tea:     { name: 'Tea',     color: '#2dd4bf', deep: '#0b5f55', shape: 'triangle', tag: 'draw & mend' },
  kite:    { name: 'Kite',    color: '#fb7185', deep: '#8c1d30', shape: 'diamond',  tag: 'pierce shields' },
  drum:    { name: 'Drum',    color: '#a78bfa', deep: '#4c2a8f', shape: 'square',   tag: 'guard & rally' },
};

// Card fields: cost (energy), kind (attack/shield/heal/draw/energy/buff),
// power (the big number), pierce (attack damage that ignores shield),
// extra (secondary effect, e.g. {shield:4} or {draw:1}).
export const CARDS = {
  ember:    { id: 'ember',    name: 'Ember Spark',   suit: 'lantern', cost: 1, kind: 'attack', power: 4,
              text: 'Deal 4 damage.' },
  flare:    { id: 'flare',    name: 'Lantern Flare', suit: 'lantern', cost: 2, kind: 'attack', power: 7,
              text: 'Deal 7 damage.' },
  blaze:    { id: 'blaze',    name: 'Festival Blaze', suit: 'lantern', cost: 3, kind: 'attack', power: 11,
              text: 'Deal 11 damage. The whole street watches.' },
  glow:     { id: 'glow',     name: 'Warm Glow',     suit: 'lantern', cost: 1, kind: 'heal',   power: 5,
              text: 'Heal 5 life.' },

  sip:      { id: 'sip',      name: 'Tea Sip',       suit: 'tea',     cost: 0, kind: 'draw',   power: 1,
              extra: { heal: 2 }, text: 'Draw 1 card. Heal 2.' },
  brew:     { id: 'brew',     name: 'Jade Brew',     suit: 'tea',     cost: 1, kind: 'draw',   power: 2,
              text: 'Draw 2 cards.' },
  veil:     { id: 'veil',     name: 'Steam Veil',    suit: 'tea',     cost: 1, kind: 'shield', power: 6,
              text: 'Gain 6 shield.' },
  draught:  { id: 'draught',  name: 'Bitter Draught', suit: 'tea',    cost: 2, kind: 'attack', power: 5,
              extra: { draw: 1 }, text: 'Deal 5 damage. Draw 1.' },

  dive:     { id: 'dive',     name: 'Kite Dive',     suit: 'kite',    cost: 1, kind: 'attack', power: 5, pierce: 2,
              text: 'Deal 5 damage. 2 pierces shield.' },
  ribbon:   { id: 'ribbon',   name: 'Sky Ribbon',    suit: 'kite',    cost: 2, kind: 'attack', power: 8, pierce: 3,
              text: 'Deal 8 damage. 3 pierces shield.' },
  tailwind: { id: 'tailwind', name: 'Tailwind',      suit: 'kite',    cost: 1, kind: 'energy', power: 2,
              text: 'Gain 2 energy this turn.' },
  gust:     { id: 'gust',     name: 'Gust Wall',     suit: 'kite',    cost: 2, kind: 'shield', power: 9,
              text: 'Gain 9 shield.' },

  beat:     { id: 'beat',     name: 'Drumbeat',      suit: 'drum',    cost: 1, kind: 'attack', power: 3,
              extra: { shield: 3 }, text: 'Deal 3 damage. Gain 3 shield.' },
  wardrum:  { id: 'wardrum',  name: 'War Drum',      suit: 'drum',    cost: 2, kind: 'buff',   power: 3,
              text: '+3 power to your attacks this turn.' },
  rhythm:   { id: 'rhythm',   name: 'Iron Rhythm',   suit: 'drum',    cost: 2, kind: 'shield', power: 10,
              text: 'Gain 10 shield.' },
  thunder:  { id: 'thunder',  name: 'Thunder Roll',  suit: 'drum',    cost: 3, kind: 'attack', power: 9,
              extra: { shield: 4 }, text: 'Deal 9 damage. Gain 4 shield.' },
};

// 24-card deck: the cheap staples come in pairs, the finishers are singletons,
// so drawing into a same-suit chain is a plan, not an accident.
const RECIPE = [
  'ember', 'ember', 'flare', 'flare', 'blaze', 'glow',
  'sip', 'sip', 'brew', 'veil', 'veil', 'draught',
  'dive', 'dive', 'ribbon', 'tailwind', 'gust', 'gust',
  'beat', 'beat', 'wardrum', 'rhythm', 'rhythm', 'thunder',
];

let uid = 0;
export function makeCard(id) {
  return { ...CARDS[id], uid: ++uid };
}

export function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildDeck(rng) {
  return shuffle(RECIPE.map(makeCard), rng);
}

// Small deterministic RNG so ?seed= screenshots and replays are stable.
export function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
