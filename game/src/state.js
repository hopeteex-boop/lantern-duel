// state.js — Lantern Duel rules. Pure state transitions: every function
// mutates the state object and returns a list of events ({type, ...}) that
// main.js turns into animation and sound. No DOM in here.
//
// The heart of the game is the suit chain: each card you play this turn of a
// suit you have already played gains +1 power per earlier card of that suit
// (2nd Lantern +1, 3rd +2…). Order matters — draw first to find chain
// pieces, War Drum before attacks, Tailwind to afford the finisher.
//
// The second heart is counterplay: every telegraphed intent has a specific
// answer, tracked in state.turnTrack and shown live on the intent banner.
//   ATTACK  — gain any shield this turn and the attack is BROKEN: each hit
//             is halved (rounded down) and Vex takes 3 counter damage.
//   SHIELD  — Kite attack cards deal +3 and strip her existing shield.
//   HEAL    — damage you deal her this turn interrupts the mend point for
//             point (actual life lost, so her shield still protects it).
//   CHARGE  — play 3+ cards this turn and the charge fizzles to nothing.
// So the same hand plays differently against each intent: shield into the
// dive, save Kite for her guard, race the mend, or combo out the charge.

import { buildDeck, makeCard, shuffle } from './deck.js';
import { buildRivalDeck, chooseIntent } from './ai.js';

export const MAX_HP = 30;
export const HAND_SIZE = 5;
export const COUNTER_DAMAGE = 3; // riposte when her attack is broken
export const GUARD_PIERCE_BONUS = 3; // Kite bonus into a SHIELD intent

function freshTrack() {
  return { shieldGained: 0, damageDealt: 0, kitePierced: false, cardsPlayed: 0 };
}

export function intentKinds(state) {
  return state.rival.intent.map((a) => a.kind);
}

// Is the counter for one intent kind satisfied by what you have done so far?
export function counterReady(state, kind) {
  const t = state.turnTrack;
  if (kind === 'attack') return t.shieldGained > 0;
  if (kind === 'shield') return t.kitePierced;
  if (kind === 'heal') return t.damageDealt > 0;
  if (kind === 'charge') return t.cardsPlayed >= 3;
  return false;
}

// One hint line per telegraphed intent, for the banner. The wording flips
// from instruction to confirmation the moment the counter is set up, so the
// player sees the plan land before ending the turn.
export function counterHints(state) {
  const t = state.turnTrack;
  return state.rival.intent.map((a) => {
    const ready = counterReady(state, a.kind);
    let hint;
    if (a.kind === 'attack') {
      hint = ready
        ? 'COUNTER READY: shield breaks it — half damage, she takes 3'
        : 'COUNTER: gain shield to break it — half damage, she takes 3';
    } else if (a.kind === 'shield') {
      hint = ready
        ? 'COUNTER READY: Kite pierced her guard (+3, shield stripped)'
        : 'COUNTER: Kite pierces her guard (+3, strips her shield)';
    } else if (a.kind === 'heal') {
      hint = ready
        ? `COUNTER READY: her mend is interrupted (-${Math.min(t.damageDealt, a.value)} so far)`
        : 'COUNTER: damage interrupts her mend, point for point';
    } else if (a.kind === 'charge') {
      hint = ready
        ? 'COUNTER READY: 3 cards played — her charge fizzles'
        : `COUNTER: play 3 cards to fizzle her charge (${t.cardsPlayed}/3)`;
    } else {
      hint = '';
    }
    return { kind: a.kind, ready, hint };
  });
}

export function newGame(rng) {
  const state = {
    rng,
    phase: 'title', // title | player | rival | over
    turn: 1,
    player: {
      name: 'You', title: 'Lantern Keeper',
      hp: MAX_HP, maxHp: MAX_HP, shield: 0,
      energy: 3, maxEnergy: 3,
      hand: [], deck: buildDeck(rng), discard: [],
    },
    rival: {
      name: 'Madame Vex', title: 'Kite Widow of the Night Market',
      hp: 42, maxHp: 42, shield: 0, charge: 0,
      hand: [], deck: buildRivalDeck(rng), discard: [], intent: [],
    },
    chain: {},          // suit -> cards of that suit played this turn
    playedThisTurn: [], // cards on the table, in order
    buff: 0,            // War Drum attack bonus this turn
    turnTrack: freshTrack(), // counterplay progress this turn (see header)
    winner: null,
    stats: { played: 0, damage: 0, biggestChain: 0, turns: 0 },
    log: [],
  };
  return state;
}

export function energyForTurn(turn) {
  return Math.min(3 + Math.floor((turn - 1) / 2), 5); // 3,3,4,4,5,5…
}

function drawCards(state, n, events) {
  const p = state.player;
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) {
      if (!p.discard.length) break;
      p.deck = shuffle(p.discard, state.rng);
      p.discard = [];
      events.push({ type: 'reshuffle' });
    }
    if (p.hand.length < 8) p.hand.push(p.deck.pop());
  }
}

function refillRival(state) {
  const r = state.rival;
  while (r.hand.length < 4) {
    if (!r.deck.length) { r.deck = shuffle(r.discard, state.rng); r.discard = []; }
    if (!r.deck.length) break;
    r.hand.push(r.deck.pop());
  }
}

// Damage through shield; `pierce` points of it ignore shield entirely.
export function dealDamage(target, amount, pierce = 0) {
  const through = Math.min(pierce, amount);
  const rest = amount - through;
  const blocked = Math.min(target.shield, rest);
  target.shield -= blocked;
  const hpLoss = through + (rest - blocked);
  target.hp = Math.max(0, target.hp - hpLoss);
  return { hpLoss, blocked };
}

export function startDuel(state) {
  const events = [];
  state.phase = 'player';
  state.turn = 1;
  state.stats.turns = 1;
  state.turnTrack = freshTrack();
  drawCards(state, HAND_SIZE, events);
  refillRival(state);
  state.rival.intent = chooseIntent(state, state.rng);
  state.log = ['The market holds its breath. Madame Vex shows her hand.'];
  return events;
}

// What a card would do right now, chain and buff included — the number the
// card face shows, so the decision is never a guess.
// Kite attacks into a telegraphed SHIELD intent hit harder — the bonus is
// part of effectivePower so the card face shows the real number up front.
export function guardPierceBonus(state, card) {
  return card.suit === 'kite' && card.kind === 'attack' &&
    intentKinds(state).includes('shield') ? GUARD_PIERCE_BONUS : 0;
}

export function effectivePower(state, card) {
  const chainBonus = state.chain[card.suit] || 0;
  const buffBonus = card.kind === 'attack' ? state.buff : 0;
  const scales = ['attack', 'shield', 'heal'].includes(card.kind);
  return card.power + (scales ? chainBonus : 0) + buffBonus +
    guardPierceBonus(state, card);
}

export function canPlay(state, card) {
  return state.phase === 'player' && card.cost <= state.player.energy;
}

export function playCard(state, uid) {
  const events = [];
  const p = state.player;
  const idx = p.hand.findIndex((c) => c.uid === uid);
  if (idx < 0) return events;
  const card = p.hand[idx];
  if (!canPlay(state, card)) {
    events.push({ type: 'denied', card });
    return events;
  }

  const chainBefore = state.chain[card.suit] || 0;
  const power = effectivePower(state, card);
  const kinds = intentKinds(state);
  const readyBefore = new Set(kinds.filter((k) => counterReady(state, k)));
  const shieldBefore = p.shield;
  p.energy -= card.cost;
  p.hand.splice(idx, 1);
  state.chain[card.suit] = chainBefore + 1;
  state.playedThisTurn.push(card);
  state.turnTrack.cardsPlayed++;
  state.stats.played++;
  state.stats.biggestChain = Math.max(state.stats.biggestChain, chainBefore + 1);
  events.push({ type: 'played', card, power, chain: chainBefore });

  if (card.kind === 'attack') {
    // Guard counter: a Kite attack into her SHIELD intent strips the shield
    // she already has before the (bonused) hit lands.
    if (guardPierceBonus(state, card) > 0) {
      const stripped = state.rival.shield;
      state.rival.shield = 0;
      state.turnTrack.kitePierced = true;
      events.push({ type: 'counter-trigger', kind: 'shield', stripped,
        text: stripped > 0
          ? `Kite pierces her guard — ${stripped} shield stripped, +${GUARD_PIERCE_BONUS} damage.`
          : `Kite pierces her guard — +${GUARD_PIERCE_BONUS} damage.` });
    }
    const hit = dealDamage(state.rival, power, card.pierce || 0);
    state.stats.damage += hit.hpLoss;
    state.turnTrack.damageDealt += hit.hpLoss;
    events.push({ type: 'hit-rival', amount: power, ...hit });
  } else if (card.kind === 'shield') {
    p.shield = Math.min(24, p.shield + power);
    events.push({ type: 'shield-player', amount: power });
  } else if (card.kind === 'heal') {
    const healed = Math.min(p.maxHp - p.hp, power);
    p.hp += healed;
    events.push({ type: 'heal-player', amount: healed });
  } else if (card.kind === 'draw') {
    drawCards(state, card.power, events);
    events.push({ type: 'draw', amount: card.power });
  } else if (card.kind === 'energy') {
    p.energy += card.power;
    events.push({ type: 'energy', amount: card.power });
  } else if (card.kind === 'buff') {
    state.buff += card.power;
    events.push({ type: 'buff', amount: card.power });
  }

  // Secondary effects (Drumbeat's shield, Tea Sip's heal, …) also chain.
  const ex = card.extra || {};
  if (ex.shield) {
    const v = ex.shield + chainBefore;
    p.shield = Math.min(24, p.shield + v);
    events.push({ type: 'shield-player', amount: v });
  }
  if (ex.heal) {
    const healed = Math.min(p.maxHp - p.hp, ex.heal + chainBefore);
    p.hp += healed;
    if (healed) events.push({ type: 'heal-player', amount: healed });
  }
  if (ex.draw) {
    drawCards(state, ex.draw, events);
    events.push({ type: 'draw', amount: ex.draw });
  }

  // Counterplay bookkeeping: any shield gained this turn (main effect or a
  // secondary like Drumbeat's) arms the attack-break; the moment a counter
  // condition first becomes true, say so — the banner flips to READY too.
  state.turnTrack.shieldGained += Math.max(0, p.shield - shieldBefore);
  const READY_TEXT = {
    attack: 'Counter ready — your shield will break her attack.',
    shield: 'Counter ready — her guard is pierced.',
    heal: 'Counter ready — her mend is interrupted.',
    charge: 'Counter ready — 3 cards played, her charge will fizzle.',
  };
  for (const kind of new Set(kinds)) {
    if (!readyBefore.has(kind) && counterReady(state, kind)) {
      events.push({ type: 'counter-ready', kind, text: READY_TEXT[kind] });
    }
  }

  if (state.rival.hp <= 0) {
    state.phase = 'over';
    state.winner = 'player';
    events.push({ type: 'victory' });
  }
  return events;
}

// End of your turn: unplayed cards are discarded, Madame Vex plays her
// telegraphed intent card by card, then a fresh hand is dealt.
export function endTurn(state) {
  const events = [];
  const p = state.player;
  const r = state.rival;
  p.discard.push(...p.hand, ...state.playedThisTurn);
  p.hand = [];
  state.playedThisTurn = [];
  state.chain = {};
  state.buff = 0;
  state.phase = 'rival';

  // Counterplay resolves here: what you did on your turn rewrites her intent.
  const track = state.turnTrack;
  let counterDamageDealt = false; // riposte lands once, even vs two attacks
  for (const action of r.intent) {
    const i = r.hand.findIndex((c) => c.uid === action.card.uid);
    if (i >= 0) r.discard.push(r.hand.splice(i, 1)[0]);
    if (action.kind === 'attack') {
      const broken = track.shieldGained > 0;
      const perHit = broken ? Math.floor(action.value / 2) : action.value;
      if (broken) {
        events.push({ type: 'counter-trigger', kind: 'attack',
          text: `Her attack is broken — ${action.value} becomes ${perHit}${action.hits > 1 ? ` ×${action.hits}` : ''}.` });
      }
      for (let h = 0; h < action.hits; h++) {
        const hit = dealDamage(p, perHit);
        events.push({ type: 'hit-player', amount: perHit, ...hit, card: action.card, broken });
        if (p.hp <= 0) break;
      }
      r.charge = 0;
      if (broken && !counterDamageDealt && p.hp > 0) {
        counterDamageDealt = true;
        r.hp = Math.max(0, r.hp - COUNTER_DAMAGE);
        state.stats.damage += COUNTER_DAMAGE;
        events.push({ type: 'counter-damage', amount: COUNTER_DAMAGE,
          text: `Counter! Madame Vex takes ${COUNTER_DAMAGE} damage.` });
      }
    } else if (action.kind === 'shield') {
      r.shield = Math.min(24, r.shield + action.value);
      events.push({ type: 'shield-rival', amount: action.value, card: action.card });
    } else if (action.kind === 'heal') {
      const interrupted = Math.min(action.value, track.damageDealt);
      if (interrupted > 0) {
        events.push({ type: 'counter-trigger', kind: 'heal', interrupted,
          text: interrupted >= action.value
            ? 'Her mend is fully interrupted — no healing.'
            : `Her mend is interrupted — heal ${action.value} becomes ${action.value - interrupted}.` });
      }
      const healed = Math.min(r.maxHp - r.hp, action.value - interrupted);
      r.hp += healed;
      events.push({ type: 'heal-rival', amount: healed, interrupted, card: action.card });
    } else if (action.kind === 'charge') {
      if (track.cardsPlayed >= 3) {
        events.push({ type: 'counter-trigger', kind: 'charge',
          text: 'Her charge fizzles — your 3-card combo scattered it.' });
      } else {
        r.charge += action.value;
        events.push({ type: 'charge-rival', amount: action.value, card: action.card });
      }
    }
    if (p.hp <= 0 || r.hp <= 0) break;
  }

  if (p.hp <= 0) {
    state.phase = 'over';
    state.winner = 'rival';
    events.push({ type: 'defeat' });
    return events;
  }
  if (r.hp <= 0) { // the riposte can finish her
    state.phase = 'over';
    state.winner = 'player';
    events.push({ type: 'victory' });
    return events;
  }

  // Shield is a tempo play, not a savings account: half of it (rounded
  // down) fades before your next turn, so turtling cannot stall forever.
  p.shield = Math.floor(p.shield / 2);
  state.turn++;
  state.stats.turns = state.turn;
  p.maxEnergy = energyForTurn(state.turn);
  p.energy = p.maxEnergy;
  drawCards(state, HAND_SIZE, events);
  refillRival(state);
  r.intent = chooseIntent(state, state.rng);
  state.turnTrack = freshTrack();
  state.phase = 'player';
  events.push({ type: 'new-turn', turn: state.turn });
  return events;
}

// Deterministic staged scenes for screenshots (?shot=cover etc.). These are
// ordinary mid-duel states built through the same structures the game uses.
export function stageShot(state, shot) {
  const p = state.player;
  const r = state.rival;
  const hand = (ids) => ids.map(makeCard);

  if (shot === 'cover' || shot === 'play') {
    state.phase = 'player';
    state.turn = 4;
    state.stats = { played: 11, damage: 16, biggestChain: 3, turns: 4 };
    p.hp = 24; p.shield = 6; p.maxEnergy = 4; p.energy = 2;
    p.hand = hand(['flare', 'brew', 'dive', 'glow', 'thunder']);
    p.deck = p.deck.slice(0, 9);
    p.discard = hand(['ember', 'sip', 'beat', 'brew', 'gust', 'ember']);
    // Ember Spark hit her, then Steam Veil went up: shield gained this turn,
    // so the counter against her ATTACK 10 is already READY on the banner.
    state.playedThisTurn = hand(['ember', 'veil']);
    state.chain = { lantern: 1, tea: 1 };
    state.turnTrack = { shieldGained: 6, damageDealt: 0, kitePierced: false, cardsPlayed: 2 };
    r.hp = 27; r.maxHp = 42; r.shield = 4; r.charge = 0;
    r.hand = [
      { id: 'rdive', name: 'Vex Dive', suit: 'kite', kind: 'attack', power: 10, text: 'Deal 10 damage.', uid: 9001 },
      { id: 'guard', name: 'Silk Guard', suit: 'drum', kind: 'shield', power: 8, text: 'Gain 8 shield.', uid: 9002 },
      { id: 'mend', name: 'Night Mend', suit: 'tea', kind: 'heal', power: 7, text: 'Heal 7 life.', uid: 9003 },
      { id: 'flurry', name: 'Twin Flurry', suit: 'lantern', kind: 'attack', power: 5, hits: 2, text: 'Deal 5 damage twice.', uid: 9004 },
    ];
    r.intent = [{ card: r.hand[0], kind: 'attack', value: 10, hits: 1 }];
    state.log = ['Steam Veil is up — her attack will break on your shield.'];
  } else if (shot === 'victory' || shot === 'end') {
    stageShot(state, 'cover');
    state.phase = 'over';
    state.winner = 'player';
    state.turn = 7;
    p.hp = 17; p.shield = 3;
    r.hp = 0; r.shield = 0; r.intent = [];
    state.stats = { played: 23, damage: 47, biggestChain: 4, turns: 7 };
  } else if (shot === 'defeat') {
    stageShot(state, 'cover');
    state.phase = 'over';
    state.winner = 'rival';
    state.turn = 8;
    p.hp = 0; p.shield = 0;
    r.hp = 8; r.shield = 5; r.intent = [];
    state.stats = { played: 26, damage: 27, biggestChain: 3, turns: 8 };
  }
  return state;
}
