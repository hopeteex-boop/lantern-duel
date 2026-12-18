// ai.js — Madame Vex, the rival. She holds a face-up hand of four cards and
// telegraphs her intent: the card(s) she will play at the end of your turn
// glow, and the intent banner spells out the numbers. You always know what
// is coming — the game is deciding how to answer it (shield up, heal, race
// her down, or pierce through her guard).

import { shuffle } from './deck.js';

// Rival cards reuse the suit language so her hand reads like yours.
export const RIVAL_CARDS = {
  slash:  { id: 'slash',  name: 'Ribbon Slash', suit: 'kite',    kind: 'attack', power: 7,
            text: 'Deal 7 damage.' },
  dive:   { id: 'rdive',  name: 'Vex Dive',     suit: 'kite',    kind: 'attack', power: 10,
            text: 'Deal 10 damage.' },
  guard:  { id: 'guard',  name: 'Silk Guard',   suit: 'drum',    kind: 'shield', power: 8,
            text: 'Gain 8 shield.' },
  mend:   { id: 'mend',   name: 'Night Mend',   suit: 'tea',     kind: 'heal',   power: 7,
            text: 'Heal 7 life.' },
  surge:  { id: 'surge',  name: 'Storm Surge',  suit: 'lantern', kind: 'charge', power: 4,
            text: 'Next attack +4.' },
  flurry: { id: 'flurry', name: 'Twin Flurry',  suit: 'lantern', kind: 'attack', power: 5, hits: 2,
            text: 'Deal 5 damage twice.' },
};

const RIVAL_RECIPE = ['slash', 'slash', 'dive', 'guard', 'guard', 'mend', 'surge', 'flurry', 'slash', 'guard'];

let ruid = 0;
export function buildRivalDeck(rng) {
  return shuffle(RIVAL_RECIPE.map((id) => ({ ...RIVAL_CARDS[id], uid: ++ruid })), rng);
}

// Pick the intent for this turn from her hand. Behaviour, in plain terms:
// hurt rivals mend, shielded players get charged up or flurried, and from
// turn 3 she plays two cards. Values grow a little as the duel drags on so
// turtling forever loses.
export function chooseIntent(state, rng) {
  const { rival, player, turn } = state;
  const hand = rival.hand;
  const byKind = (kind) => hand.filter((c) => c.kind === kind);
  const scale = turn >= 8 ? 3 : turn >= 5 ? 2 : turn >= 3 ? 1 : 0;

  const picks = [];
  const hurt = rival.hp <= rival.maxHp * 0.45;
  const playerGuarded = player.shield >= 7;

  if (hurt && byKind('heal').length && rng() < 0.8) {
    picks.push(byKind('heal')[0]);
  } else if (playerGuarded && byKind('charge').length && rng() < 0.7) {
    picks.push(byKind('charge')[0]);
  } else {
    const attacks = byKind('attack').sort((a, b) => b.power - a.power);
    if (attacks.length) picks.push(attacks[Math.floor(rng() * Math.min(2, attacks.length))]);
    else if (byKind('shield').length) picks.push(byKind('shield')[0]);
    else if (hand.length) picks.push(hand[0]);
  }

  if (turn >= 3) {
    const rest = hand.filter((c) => !picks.includes(c));
    const second =
      rest.find((c) => c.kind === 'attack') ||
      rest.find((c) => c.kind === 'shield' && rival.shield < 5) ||
      rest[0];
    if (second) picks.push(second);
  }

  return picks.map((card) => ({
    card,
    kind: card.kind,
    value: card.power + (card.kind === 'attack' || card.kind === 'heal' ? scale : 0) +
      (card.kind === 'attack' ? rival.charge : 0),
    hits: card.hits || 1,
  }));
}

export function intentLabel(intent) {
  if (!intent.length) return 'Watching…';
  const parts = intent.map((a) => {
    if (a.kind === 'attack') return `ATTACK ${a.value}${a.hits > 1 ? ` ×${a.hits}` : ''}`;
    if (a.kind === 'shield') return `SHIELD +${a.value}`;
    if (a.kind === 'heal') return `HEAL ${a.value}`;
    if (a.kind === 'charge') return `CHARGE +${a.value}`;
    return a.kind;
  });
  return parts.join('   ·   ');
}
