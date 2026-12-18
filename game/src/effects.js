// effects.js — feel: WebAudio bleeps (created on first click, never before),
// floating damage numbers, screen shake, a card flying to the table, and
// paper lanterns rising on victory. All DOM/CSS, no assets.

let audio = null;
export function unlockAudio() {
  if (!audio) {
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; }
  }
  if (audio && audio.state === 'suspended') audio.resume();
}

function tone(freq, dur, type = 'sine', gain = 0.08, when = 0, slideTo = null) {
  if (!audio) return;
  const t = audio.currentTime + when;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audio.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  play:   () => { tone(520, 0.12, 'triangle', 0.07, 0, 780); },
  hit:    () => { tone(180, 0.18, 'sawtooth', 0.09, 0, 70); tone(90, 0.22, 'sine', 0.12); },
  hurt:   () => { tone(140, 0.25, 'sawtooth', 0.09, 0, 60); },
  shield: () => { tone(340, 0.16, 'triangle', 0.07, 0, 460); },
  heal:   () => { tone(523, 0.16, 'sine', 0.07); tone(784, 0.22, 'sine', 0.07, 0.09); },
  draw:   () => { tone(700, 0.08, 'triangle', 0.05, 0, 950); },
  denied: () => { tone(160, 0.14, 'square', 0.05); },
  chain:  (n) => { tone(600 + n * 140, 0.14, 'triangle', 0.08, 0, 900 + n * 160); },
  counter: () => { tone(880, 0.12, 'square', 0.05); tone(1318, 0.18, 'triangle', 0.08, 0.07); },
  win:    () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, i * 0.13)),
  lose:   () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'sine', 0.09, i * 0.17)),
};

// A big number that pops over an element and floats away.
export function floatText(anchorEl, text, cls) {
  if (!anchorEl) return;
  const stage = document.getElementById('stage');
  const a = anchorEl.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const scale = s.width / 1280;
  const el = document.createElement('div');
  el.className = `float-text ${cls || ''}`;
  el.textContent = text;
  el.style.left = `${(a.left + a.width / 2 - s.left) / scale}px`;
  el.style.top = `${(a.top + a.height / 3 - s.top) / scale}px`;
  stage.appendChild(el);
  setTimeout(() => el.remove(), 1150);
}

export function shake(el, hard = false) {
  if (!el) return;
  el.classList.remove('shake', 'shake-hard');
  void el.offsetWidth; // restart the animation
  el.classList.add(hard ? 'shake-hard' : 'shake');
  setTimeout(() => el.classList.remove('shake', 'shake-hard'), 480);
}

export function pulse(el) {
  if (!el) return;
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
  setTimeout(() => el.classList.remove('pulse'), 520);
}

// Clone a card element and fly it to the centre of the table with a flip,
// resolving when it lands. The real state change happens after, so the
// table row the card joins is already waiting for it.
export function flyToTable(cardEl) {
  return new Promise((resolve) => {
    if (!cardEl) return resolve();
    const stage = document.getElementById('stage');
    const target = document.getElementById('played-row');
    const a = cardEl.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    const scale = s.width / 1280;
    const ghost = cardEl.cloneNode(true);
    ghost.className = 'card flying';
    ghost.style.left = `${(a.left - s.left) / scale}px`;
    ghost.style.top = `${(a.top - s.top) / scale}px`;
    ghost.style.width = `${a.width / scale}px`;
    ghost.style.height = `${a.height / scale}px`;
    stage.appendChild(ghost);
    cardEl.style.visibility = 'hidden';
    const dx = (t.left + t.width / 2 - (a.left + a.width / 2)) / scale;
    const dy = (t.top + t.height / 2 - (a.top + a.height / 2)) / scale;
    requestAnimationFrame(() => {
      ghost.style.transform = `translate(${dx}px, ${dy}px) scale(0.62) rotateY(360deg)`;
      ghost.style.opacity = '0.92';
    });
    setTimeout(() => { ghost.remove(); resolve(); }, 340);
  });
}

// Victory: a sky full of paper lanterns drifting up. Defeat gets none —
// the stage simply dims (see .dimmed in style.css).
export function lanternConfetti() {
  const stage = document.getElementById('stage');
  const colors = ['#ffb020', '#fb7185', '#2dd4bf', '#a78bfa', '#fde68a'];
  for (let i = 0; i < 30; i++) {
    const el = document.createElement('div');
    el.className = 'rising-lantern';
    const size = 10 + Math.random() * 20;
    el.style.width = `${size}px`;
    el.style.height = `${size * 1.25}px`;
    el.style.left = `${Math.random() * 1240}px`;
    el.style.background = `radial-gradient(circle at 50% 40%, #fff7e0, ${colors[i % colors.length]} 70%)`;
    el.style.animationDelay = `${Math.random() * 1.6}s`;
    el.style.animationDuration = `${3.4 + Math.random() * 2.6}s`;
    stage.appendChild(el);
    setTimeout(() => el.remove(), 7000);
  }
}
