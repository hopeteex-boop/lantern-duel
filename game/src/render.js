// render.js — all DOM drawing. render(state) rebuilds the table zones from
// state; main.js owns input (event delegation on [data-uid]) and timing.
// Cards are big, numbers are huge, and every suit is colour + shape, because
// the table has to read shrunk to a thumbnail.

import { SUITS } from './deck.js';
import { effectivePower, canPlay, counterHints, guardPierceBonus } from './state.js';
import { intentLabel } from './ai.js';

const KIND_LABEL = {
  attack: 'DAMAGE', shield: 'SHIELD', heal: 'HEAL',
  draw: 'DRAW', energy: 'ENERGY', buff: 'POWER +', charge: 'CHARGE +',
};

// Suit glyphs as inline SVG: lantern=circle, tea=triangle cup,
// kite=diamond, drum=square. Shape carries the meaning, colour backs it up.
export function suitGlyph(suit, size = 44) {
  const c = SUITS[suit].color;
  const shapes = {
    lantern: `<ellipse cx="25" cy="26" rx="17" ry="20" fill="${c}"/>
      <path d="M14 14 Q25 26 14 38 M36 14 Q25 26 36 38 M25 6 V46" stroke="#7c4a00" stroke-width="2.4" fill="none"/>
      <rect x="19" y="2" width="12" height="5" rx="2" fill="#7c4a00"/>
      <rect x="19" y="45" width="12" height="5" rx="2" fill="#7c4a00"/>`,
    tea: `<path d="M8 16 L42 16 L36 42 Q25 48 14 42 Z" fill="${c}"/>
      <path d="M42 20 Q50 24 42 32" stroke="${c}" stroke-width="4" fill="none"/>
      <path d="M18 10 Q21 5 18 1 M28 10 Q31 5 28 1" stroke="#bff5ec" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    kite: `<path d="M25 3 L44 22 L25 41 L6 22 Z" fill="${c}"/>
      <path d="M25 3 V41 M6 22 H44" stroke="#7c1226" stroke-width="2.4"/>
      <path d="M25 41 Q18 46 24 50" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    drum: `<rect x="7" y="13" width="36" height="28" rx="5" fill="${c}"/>
      <ellipse cx="25" cy="13" rx="18" ry="5" fill="#e9e2ff"/>
      <path d="M14 18 V37 M25 20 V39 M36 18 V37 M9 27 H41" stroke="#3b1d78" stroke-width="2.4" fill="none"/>
      <path d="M14 4 L22 11 M36 4 L28 11" stroke="#e9e2ff" stroke-width="3.4" stroke-linecap="round"/>`,
  };
  return `<svg class="glyph" width="${size}" height="${size}" viewBox="0 0 50 52" aria-hidden="true">${shapes[suit]}</svg>`;
}

function avatar(who) {
  // Two hooded duelists drawn in SVG: you with a lantern, Vex with a kite.
  if (who === 'player') {
    return `<svg viewBox="0 0 100 100" class="avatar-svg" aria-hidden="true">
      <circle cx="50" cy="50" r="47" fill="#2a1a05"/>
      <path d="M50 12 Q78 20 76 52 Q74 84 50 90 Q26 84 24 52 Q22 20 50 12Z" fill="#b45309"/>
      <circle cx="50" cy="44" r="17" fill="#fcd9b8"/>
      <path d="M33 40 Q50 24 67 40 Q64 28 50 27 Q36 28 33 40Z" fill="#7c2d12"/>
      <circle cx="43" cy="45" r="2.6" fill="#1f2937"/><circle cx="57" cy="45" r="2.6" fill="#1f2937"/>
      <path d="M44 55 Q50 59 56 55" stroke="#92400e" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <ellipse cx="82" cy="72" rx="10" ry="12" fill="#ffb020"/>
      <path d="M76 63 Q82 72 76 81 M88 63 Q82 72 88 81" stroke="#7c4a00" stroke-width="1.8" fill="none"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 100 100" class="avatar-svg" aria-hidden="true">
    <circle cx="50" cy="50" r="47" fill="#2b0a14"/>
    <path d="M50 10 Q80 18 78 52 Q76 86 50 92 Q24 86 22 52 Q20 18 50 10Z" fill="#881337"/>
    <circle cx="50" cy="44" r="17" fill="#f3e2d8"/>
    <path d="M32 42 Q50 20 68 42 L64 30 Q50 24 36 30Z" fill="#1f1025"/>
    <path d="M38 44 L46 46 M62 44 L54 46" stroke="#1f2937" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="43" cy="48" r="2.4" fill="#be123c"/><circle cx="57" cy="48" r="2.4" fill="#be123c"/>
    <path d="M45 58 Q50 55 55 58" stroke="#881337" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M82 18 L92 32 L82 46 L72 32Z" fill="#fb7185"/>
    <path d="M82 18 V46 M72 32 H92" stroke="#7c1226" stroke-width="1.8"/>
  </svg>`;
}

function hpBar(person) {
  const pct = Math.max(0, Math.round((person.hp / person.maxHp) * 100));
  const cls = pct > 50 ? 'hp-good' : pct > 25 ? 'hp-mid' : 'hp-low';
  return `<div class="hp-row">
      <span class="hp-heart">♥</span>
      <span class="hp-num">${person.hp}<small> / ${person.maxHp}</small></span>
      ${person.shield > 0 ? `<span class="shield-badge">SHIELD ${person.shield}</span>` : ''}
    </div>
    <div class="hp-track"><div class="hp-fill ${cls}" style="width:${pct}%"></div></div>`;
}

function portrait(person, who, extra = '') {
  return `<div class="portrait ${who}" id="${who}-portrait">
    <div class="portrait-head">${avatar(who)}
      <div class="portrait-names"><div class="p-name">${person.name}</div>
      <div class="p-title">${person.title}</div></div>
    </div>
    ${hpBar(person)}${extra}
  </div>`;
}

export function cardHTML(state, card, opts = {}) {
  const suit = SUITS[card.suit];
  // Played cards show their printed power — the chain has moved on since.
  const power = opts.rival || opts.played ? card.power : effectivePower(state, card);
  const scales = ['attack', 'shield', 'heal'].includes(card.kind) ||
    (card.extra && (card.extra.shield || card.extra.heal));
  const chainBonus = opts.rival || !scales ? 0 : (state.chain[card.suit] || 0);
  const boosted = !opts.rival && power !== card.power;
  const affordable = opts.rival || opts.played || canPlay(state, card);
  // Counterplay tag: this card answers the telegraphed intent, say so on
  // its face (shield into ATTACK, Kite into SHIELD, any hit into HEAL).
  const kinds = state.rival.intent.map((a) => a.kind);
  let counterTag = '';
  if (!opts.rival && !opts.played) {
    if (guardPierceBonus(state, card) > 0) counterTag = 'PIERCE +3';
    else if (kinds.includes('attack') &&
      (card.kind === 'shield' || (card.extra && card.extra.shield))) counterTag = 'BREAKS ATTACK';
    else if (kinds.includes('heal') && card.kind === 'attack') counterTag = 'INTERRUPTS';
  }
  const classes = [
    'card', opts.mini ? 'mini' : '', opts.played ? 'played-card' : '',
    affordable ? 'affordable' : 'unaffordable',
    opts.intent ? 'intent-card' : '',
  ].join(' ');
  return `<button type="button" class="${classes}" data-uid="${card.uid}"
      style="--suit:${suit.color};--deep:${suit.deep}"
      aria-label="${card.name}, ${suit.name} suit${opts.rival ? '' : `, cost ${card.cost}`}, ${KIND_LABEL[card.kind]} ${power}. ${card.text}">
    ${opts.rival || opts.played ? '' : `<span class="cost ${card.cost > state.player.energy && !opts.played ? 'cost-high' : ''}">${card.cost}</span>`}
    <span class="card-suit">${suitGlyph(card.suit, 24)}<span>${suit.name}</span></span>
    <span class="card-name">${card.name}</span>
    <span class="card-art">${suitGlyph(card.suit, opts.mini ? 34 : 50)}</span>
    <span class="power ${boosted ? 'boosted' : ''}"><b>${power}${card.hits > 1 ? `<i>×${card.hits}</i>` : ''}</b><small>${KIND_LABEL[card.kind]}</small></span>
    <span class="card-text">${card.text}</span>
    ${chainBonus > 0 && !opts.played ? `<span class="chain-tag">CHAIN +${chainBonus}</span>` : ''}
    ${counterTag ? `<span class="counter-tag">${counterTag}</span>` : ''}
    ${opts.intent ? '<span class="next-tag">NEXT</span>' : ''}
    ${opts.keyHint ? `<span class="key-hint">${opts.keyHint}</span>` : ''}
  </button>`;
}

function suitLegend() {
  return `<div class="legend"><div class="legend-title">FOUR SUITS — CHAIN A SUIT: EACH NEXT CARD +1</div>
    ${Object.entries(SUITS).map(([key, s]) => `
      <div class="legend-row" style="--suit:${s.color}">
        ${suitGlyph(key, 30)}<b>${s.name}</b><span>${s.tag}</span>
      </div>`).join('')}
  </div>`;
}

function chainPanel(state) {
  const active = Object.entries(state.chain).filter(([, n]) => n > 0);
  if (!active.length && !state.buff) {
    return `<div class="chain-panel idle"><div class="chain-title">SUIT CHAIN</div>
      <div class="chain-body">Play two cards of one suit:<br>the 2nd gains <b>+1</b>, 3rd <b>+2</b>…</div></div>`;
  }
  const rows = active.map(([suit, n]) => `
    <div class="chain-row" style="--suit:${SUITS[suit].color}">
      ${suitGlyph(suit, 34)}<span>${SUITS[suit].name} ×${n}</span><b>next +${n}</b>
    </div>`).join('');
  const buff = state.buff ? `<div class="chain-row buff-row"><span>War Drum</span><b>attacks +${state.buff}</b></div>` : '';
  return `<div class="chain-panel hot"><div class="chain-title">CHAIN BURNING</div>${rows}${buff}</div>`;
}

export function render(state) {
  const p = state.player;
  const r = state.rival;
  const intentUids = new Set(r.intent.map((a) => a.card.uid));

  document.getElementById('turn-badge').innerHTML =
    `<span class="turn-num">TURN ${state.turn}</span><span class="turn-sub">${state.phase === 'player' ? 'your move' : state.phase === 'rival' ? 'Vex plays…' : state.phase === 'title' ? 'ready' : 'duel over'}</span>`;

  document.getElementById('rival-zone').innerHTML =
    portrait(r, 'rival', r.charge ? `<div class="charge-note">CHARGED: next attack +${r.charge}</div>` : '');

  document.getElementById('rival-hand').innerHTML =
    `<div class="hand-label">MADAME VEX'S HAND — FACE UP</div><div class="hand-row">` +
    r.hand.map((c) => cardHTML(state, c, { mini: true, rival: true, intent: intentUids.has(c.uid) })).join('') +
    '</div>';

  const banner = document.getElementById('intent-banner');
  if (r.intent.length) {
    const hints = counterHints(state);
    const readyCount = hints.filter((h) => h.ready).length;
    const pill = readyCount === hints.length
      ? '<span class="counter-pill ready">COUNTER READY</span>'
      : readyCount > 0
        ? `<span class="counter-pill partial">COUNTER ${readyCount}/${hints.length}</span>`
        : '<span class="counter-pill open">COUNTER OPEN</span>';
    banner.classList.toggle('counter-armed', readyCount === hints.length);
    banner.innerHTML =
      `<div class="intent-row"><span class="intent-eye">INTENT</span>` +
      `<span class="intent-text${r.intent.length > 1 ? ' dual' : ''}">${intentLabel(r.intent)}</span>${pill}</div>` +
      hints.map((h) =>
        `<div class="counter-hint${h.ready ? ' ready' : ''}">${h.ready ? '✓ ' : ''}${h.hint}</div>`).join('');
  } else {
    banner.classList.remove('counter-armed');
    banner.innerHTML = '<span class="intent-text dim">No intent — the duel is decided.</span>';
  }

  document.getElementById('legend-zone').innerHTML = suitLegend();
  document.getElementById('chain-zone').innerHTML = chainPanel(state);

  document.getElementById('played-row').innerHTML =
    '<div class="hand-label">PLAYED THIS TURN</div><div class="hand-row played">' +
    (state.playedThisTurn.length
      ? state.playedThisTurn.map((c, i) =>
          `<span class="played-wrap" style="transform:rotate(${(i % 2 ? 1 : -1) * 2.5}deg)">${cardHTML(state, c, { mini: true, played: true })}</span>`).join('')
      : '<div class="played-empty">— the table is empty —</div>') +
    '</div>';

  document.getElementById('log-line').textContent = state.log[state.log.length - 1] || '';

  document.getElementById('player-zone').innerHTML = portrait(p, 'player');

  document.getElementById('player-hand').innerHTML =
    '<div class="hand-label">YOUR HAND — CLICK A CARD, OR PRESS 1–5</div><div class="hand-row">' +
    p.hand.map((c, i) => cardHTML(state, c, { keyHint: i + 1 })).join('') +
    '</div>';

  const orbs = Array.from({ length: Math.max(p.maxEnergy, p.energy) }, (_, i) =>
    `<span class="orb ${i < p.energy ? 'lit' : 'dark'}"></span>`).join('');
  document.getElementById('side-panel').innerHTML = `
    <div class="energy-box"><div class="side-label">ENERGY</div>
      <div class="orbs">${orbs}</div>
      <div class="energy-num">${p.energy}<small> / ${p.maxEnergy}</small></div>
    </div>
    <button type="button" id="end-turn" ${state.phase !== 'player' ? 'disabled' : ''}>
      END TURN<span>Enter ↵</span></button>
    <div class="pile-box">
      <div>DECK <b>${p.deck.length}</b></div>
      <div>DISCARD <b>${p.discard.length}</b></div>
    </div>`;

  renderOverlays(state);
}

function statsGrid(state) {
  const s = state.stats;
  return `<div class="stats-grid">
    <div><b>${s.turns}</b><span>turns</span></div>
    <div><b>${s.played}</b><span>cards played</span></div>
    <div><b>${s.damage}</b><span>damage dealt</span></div>
    <div><b>×${s.biggestChain}</b><span>best suit chain</span></div>
  </div>`;
}

function renderOverlays(state) {
  const title = document.getElementById('title-screen');
  const end = document.getElementById('end-screen');
  const stage = document.getElementById('stage');
  stage.classList.toggle('dimmed', state.phase === 'over' && state.winner === 'rival');

  if (state.phase === 'title') {
    title.hidden = false;
    end.hidden = true;
    title.innerHTML = `
      <div class="title-lanterns">${['lantern', 'tea', 'kite', 'drum'].map((s) => suitGlyph(s, 64)).join('')}</div>
      <h1>LANTERN&nbsp;DUEL</h1>
      <p class="title-sub">A night-market card duel against Madame Vex, the Kite Widow.<br>
      Her hand is face up. Her intent is written in lights. Beat her anyway.</p>
      <div class="howto">
        <div><b>1 · PLAY</b><span>Spend energy on attacks, shields, heals and draws — shield halves each turn, so spend it or lose it. Click a card or press 1–5; Enter ends your turn.</span></div>
        <div><b>2 · CHAIN</b><span>Cards of one suit played in a turn grow: the 2nd gains +1 power, the 3rd +2. Order is everything.</span></div>
        <div><b>3 · ANSWER</b><span>Every intent has a counter: gain shield to break her attack, Kite pierces her guard, damage interrupts her mend, 3 cards fizzle her charge.</span></div>
      </div>
      <button type="button" id="start-btn">LIGHT THE LANTERNS — START DUEL</button>
      <p class="title-foot">You 30 life · Madame Vex 42 · energy grows every two turns · first to zero loses the stall</p>`;
    return;
  }
  title.hidden = true;

  if (state.phase === 'over') {
    const won = state.winner === 'player';
    end.hidden = false;
    end.innerHTML = `
      <div class="end-panel ${won ? 'won' : 'lost'}">
        <div class="end-glyph">${suitGlyph(won ? 'lantern' : 'kite', 84)}</div>
        <h2>${won ? 'VICTORY — THE MARKET IS YOURS' : 'DEFEAT — YOUR LANTERNS GO DARK'}</h2>
        <p>${won
          ? 'Madame Vex folds her kite and bows. Every stall on the street lights a lantern in your name.'
          : 'Madame Vex collects your stall keys with a smile. The night market keeps her secret — this time.'}</p>
        ${statsGrid(state)}
        <button type="button" id="again-btn">${won ? 'DUEL AGAIN' : 'TRY AGAIN'}</button>
      </div>`;
  } else {
    end.hidden = true;
  }
}
