// Chat vocal entre les joueurs d'un salon (WebRTC via PeerJS, en maillage).
// Chaque joueur qui active sa voix appelle tous les autres et leur envoie son
// micro. Chaque appel ne va que dans un sens (on décroche sans micro), donc
// chaque direction a exactement un appel. On peut écouter sans avoir activé
// son micro.

import { PEER_PREFIX } from './config.js';
import { opt } from './settings.js';

let session = null;
let mic = null;             // flux du micro local
let muted = false;
const outCalls = new Map(); // playerId -> appel sortant (mon micro vers lui)
const inCalls = new Map();  // peerId -> { call, audio }
const retryAt = new Map();
const blocked = new Set();  // lectures refusées par le navigateur (iPhone)
let onChange = () => {};

const peerIdOf = (pid) => (pid === 'host' ? PEER_PREFIX + session.code : pid);

function changed() { try { onChange(status()); } catch { /* ignore */ } }

export function status() {
  return {
    available: !!session?.peer,
    on: !!mic,
    muted,
    listening: inCalls.size,
    sending: [...outCalls.values()].filter((c) => c.open).length,
    blocked: blocked.size > 0,
  };
}

function playStream(peerId, stream) {
  let entry = inCalls.get(peerId);
  if (!entry) return;
  if (!entry.audio) {
    const a = document.createElement('audio');
    a.autoplay = true; a.setAttribute('playsinline', '');
    a.style.display = 'none';
    document.body.appendChild(a);
    entry.audio = a;
  }
  entry.audio.srcObject = stream; entry.audio.volume = opt.vol * opt.volVoice / 1e4;
  entry.audio.play().then(() => { blocked.delete(entry.audio); changed(); }).catch(() => { blocked.add(entry.audio); changed(); });
}

// Volume des voix changé dans les réglages (l'iPhone garde son propre volume).
export function applyVoiceVolume() { for (const e of inCalls.values()) if (e.audio) e.audio.volume = opt.vol * opt.volVoice / 1e4; }

// À appeler depuis un geste de l'utilisateur : relance les sons bloqués.
export function resumeAudio() {
  for (const a of [...blocked]) a.play().then(() => { blocked.delete(a); changed(); }).catch(() => {});
}

function onIncoming(call) {
  // On décroche sans micro : ce sens est porté par mon propre appel sortant.
  const old = inCalls.get(call.peer);
  if (old) { try { old.call.close(); } catch { /* ignore */ } }
  const entry = { call, audio: old?.audio || null };
  inCalls.set(call.peer, entry);
  call.on('stream', (s) => playStream(call.peer, s));
  const end = () => {
    if (inCalls.get(call.peer)?.call !== call) return;
    if (entry.audio) { entry.audio.srcObject = null; blocked.delete(entry.audio); entry.audio.remove(); }
    inCalls.delete(call.peer); changed();
  };
  call.on('close', end); call.on('error', end);
  try { call.answer(); } catch { end(); }
  changed();
}

// Branche le vocal sur une session réseau (hôte ou invité). Sans PeerJS
// (partie solo), le vocal reste indisponible.
export function attachVoice(s, cb) {
  detachVoice();
  session = s;
  onChange = cb || (() => {});
  if (s?.peer) s.peer.on('call', onIncoming);
  changed();
}

export function detachVoice() {
  stopMic();
  for (const { call, audio } of inCalls.values()) { try { call.close(); } catch { /* ignore */ } audio?.remove(); }
  inCalls.clear(); blocked.clear();
  if (session?.peer) session.peer.off?.('call', onIncoming);
  session = null;
  changed();
}

export async function startMic() {
  if (!session?.peer || mic) return status();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Micro indisponible sur ce navigateur.');
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
  } catch {
    throw new Error('Micro refusé. Autorise-le dans les réglages du navigateur.');
  }
  muted = false;
  changed();
  return status();
}

export function stopMic() {
  for (const c of outCalls.values()) { try { c.close(); } catch { /* ignore */ } }
  outCalls.clear(); retryAt.clear();
  mic?.getTracks().forEach((t) => t.stop());
  mic = null; muted = false;
  changed();
}

export function setMuted(v) {
  muted = !!v;
  mic?.getAudioTracks().forEach((t) => { t.enabled = !muted; });
  changed();
}

// À appeler à chaque nouvel état : appelle les joueurs pas encore joints,
// raccroche ceux qui sont partis.
export function syncVoice(players) {
  if (!session?.peer || !mic) return;
  const me = session.id, now = Date.now();
  const ids = Object.keys(players || {}).filter((pid) => pid !== me && !players[pid].gone);
  for (const [pid, c] of outCalls) {
    if (!ids.includes(pid)) { try { c.close(); } catch { /* ignore */ } outCalls.delete(pid); }
  }
  for (const pid of ids) {
    if (outCalls.has(pid) || now < (retryAt.get(pid) || 0)) continue;
    let call;
    try { call = session.peer.call(peerIdOf(pid), mic); } catch { call = null; }
    if (!call) { retryAt.set(pid, now + 5000); continue; }
    outCalls.set(pid, call);
    call.on('stream', () => changed());
    const end = () => { if (outCalls.get(pid) === call) { outCalls.delete(pid); retryAt.set(pid, Date.now() + 5000); changed(); } };
    call.on('close', end); call.on('error', end);
  }
  changed();
}
