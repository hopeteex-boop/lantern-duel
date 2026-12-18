// main.js — wiring: input, turn flow, event-to-animation mapping, and the
// ?shot= staged scenes used for screenshots (ordinary states, built by
// state.stageShot through the same structures as live play).

import { mulberry32 } from './deck.js';
import { newGame, startDuel, playCard, endTurn, stageShot } from './state.js';
import { render } from './render.js';
import { unlockAudio, sfx, floatText, shake, pulse, flyToTable, lanternConfetti } from './effects.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
const shot = params.get('shot');

let state = newGame(mulberry32(seed));
let busy = false;

if (shot === 'title' || shot === 'start') {
  state.phase = 'title';
} else if (shot) {
  stageShot(state, shot);
}

// Fit the fixed 1280×720 stage into any window, centred, never cropped.
function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 720);
  document.getElementById('stage').style.transform =
    `translate(-50%, -50%) scale(${scale})`;
}
addEventListener('resize', fitStage);
fitStage();
render(state);
if (shot === 'victory' || shot === 'end') lanternConfetti();

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function say(text) {
  state.log.push(text);
  $('log-line').textContent = text;
}

// Turn rule events into numbers, shakes and sounds.
async function showEvents(events) {
  for (const ev of events) {
    if (ev.type === 'hit-rival') {
      floatText($('rival-portrait'), `-${ev.hpLoss}`, 'dmg');
      if (ev.blocked) floatText($('rival-portrait'), `shield -${ev.blocked}`, 'blocked');
      shake($('rival-portrait'), ev.hpLoss >= 8);
      sfx.hit();
    } else if (ev.type === 'hit-player') {
      floatText($('player-portrait'), `-${ev.hpLoss}`, 'dmg');
      if (ev.blocked) floatText($('player-portrait'), `shield -${ev.blocked}`, 'blocked');
      shake($('player-portrait'), ev.hpLoss >= 8);
      shake($('stage'));
      sfx.hurt();
      await wait(420);
    } else if (ev.type === 'shield-player') {
      floatText($('player-portrait'), `+${ev.amount} shield`, 'shield');
      pulse($('player-portrait'));
      sfx.shield();
    } else if (ev.type === 'shield-rival') {
      floatText($('rival-portrait'), `+${ev.amount} shield`, 'shield');
      sfx.shield();
      await wait(360);
    } else if (ev.type === 'heal-player') {
      floatText($('player-portrait'), `+${ev.amount}`, 'heal');
      sfx.heal();
    } else if (ev.type === 'heal-rival') {
      floatText($('rival-portrait'), `+${ev.amount}`, 'heal');
      sfx.heal();
      await wait(360);
    } else if (ev.type === 'charge-rival') {
      floatText($('rival-portrait'), `CHARGE +${ev.amount}`, 'charge');
      await wait(360);
    } else if (ev.type === 'counter-ready') {
      floatText($('intent-banner'), 'COUNTER READY', 'counter');
      sfx.counter();
      say(ev.text);
    } else if (ev.type === 'counter-trigger') {
      floatText($('rival-portrait'),
        { attack: 'BROKEN!', shield: 'PIERCED!', heal: 'INTERRUPTED!', charge: 'FIZZLED!' }[ev.kind] || 'COUNTER!',
        'counter');
      sfx.counter();
      say(ev.text);
      await wait(420);
    } else if (ev.type === 'counter-damage') {
      floatText($('rival-portrait'), `-${ev.amount} counter`, 'counter');
      shake($('rival-portrait'));
      sfx.hit();
      say(ev.text);
      await wait(420);
    } else if (ev.type === 'draw') {
      sfx.draw();
    } else if (ev.type === 'energy') {
      floatText($('side-panel'), `+${ev.amount} energy`, 'energy');
    } else if (ev.type === 'buff') {
      floatText($('chain-zone'), `attacks +${ev.amount}`, 'charge');
    } else if (ev.type === 'denied') {
      sfx.denied();
      say(`Not enough energy for ${ev.card.name} (cost ${ev.card.cost}).`);
    } else if (ev.type === 'victory') {
      sfx.win();
      lanternConfetti();
    } else if (ev.type === 'defeat') {
      sfx.lose();
    }
  }
}

async function onPlayCard(uid, cardEl) {
  if (busy || state.phase !== 'player') return;
  const card = state.player.hand.find((c) => c.uid === uid);
  if (!card) return;
  unlockAudio();
  if (card.cost > state.player.energy) {
    await showEvents(playCard(state, uid)); // yields the 'denied' event
    shake(cardEl);
    return;
  }
  busy = true;
  sfx.play();
  const chainBefore = state.chain[card.suit] || 0;
  if (chainBefore > 0) sfx.chain(chainBefore);
  await flyToTable(cardEl);
  const events = playCard(state, uid);
  render(state);
  await showEvents(events);
  if (chainBefore > 0 && state.phase === 'player' &&
      !events.some((e) => e.type.startsWith('counter'))) {
    say(`${card.name} rides the ${card.suit} chain (+${chainBefore}).`);
  }
  busy = false;
}

async function onEndTurn() {
  if (busy || state.phase !== 'player') return;
  unlockAudio();
  busy = true;
  say('Madame Vex plays her intent…');
  const events = endTurn(state);
  render(state);
  await wait(380);
  await showEvents(events);
  render(state);
  if (state.phase === 'player') {
    say(`Turn ${state.turn}. Vex intends: ${state.rival.intent.map((a) => a.kind).join(' + ') || 'nothing'}. Answer it.`);
  }
  busy = false;
}

function restart() {
  unlockAudio();
  state = newGame(mulberry32(Math.floor(Math.random() * 1e9)));
  startDuel(state);
  busy = false;
  render(state);
}

document.addEventListener('click', (e) => {
  const cardEl = e.target.closest('#player-hand .card');
  if (cardEl) { onPlayCard(Number(cardEl.dataset.uid), cardEl); return; }
  if (e.target.closest('#end-turn')) { onEndTurn(); return; }
  if (e.target.closest('#start-btn') || e.target.closest('#again-btn')) restart();
});

document.addEventListener('keydown', (e) => {
  if (state.phase === 'title' && (e.key === 'Enter' || e.key === ' ')) { restart(); return; }
  if (state.phase === 'over' && e.key === 'Enter') { restart(); return; }
  if (state.phase !== 'player' || busy) return;
  if (e.key >= '1' && e.key <= '8') {
    const idx = Number(e.key) - 1;
    const card = state.player.hand[idx];
    const el = document.querySelectorAll('#player-hand .card')[idx];
    if (card && el) onPlayCard(card.uid, el);
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    onEndTurn();
  }
});
