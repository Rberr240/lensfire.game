// Logique de partie, exécutée uniquement sur le téléphone de l'hôte.
// L'hôte fait autorité : PV, bouclier, éliminations, zone et classement.

import { cleanRules, fullRules, RULE_DEFAULTS } from './settings.js';
import { RULES, MAX_PLAYERS, WEAPONS, MODES, OBJ, ZOMBIE, SOLO, SQUADS, ITEMS, MISSIONS, BASE, DIFFICULTY, STORY, BUILTIN, isBuiltin, moveSpeed } from './config.js';
import { wallBetween, decodeArena, encodeArena, spawnPoint, findPath, nearestWalkable, randomWalkable, maxAliveFor, walkable } from './arena.js';

export function distanceM(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// Direction de a vers b, en degrés depuis le nord (sens horaire).
export function bearingDeg(a, b) {
  const rad = Math.PI / 180;
  const dLon = (b.lon - a.lon) * rad;
  const y = Math.sin(dLon) * Math.cos(b.lat * rad);
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos(dLon);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

// Point situé à dNorth mètres au nord et dEast mètres à l'est de p.
export function offsetPos(p, dNorth, dEast) {
  const R = 6371000, rad = Math.PI / 180;
  return { lat: p.lat + (dNorth / R) / rad, lon: p.lon + (dEast / (R * Math.cos(p.lat * rad))) / rad };
}

export const isTeamMode = (s) => !!MODES[s?.settings?.mode]?.teams;
export const isCoop = (s) => !!MODES[s?.settings?.mode]?.coop;

// Position GPS -> mètres (x vers l'est, y vers le nord) autour de anchor.
export function toLocal(anchor, p) {
  if (!anchor || !p) return { x: 0, y: 0 };
  const R = 6371000, rad = Math.PI / 180;
  return { x: (p.lon - anchor.lon) * rad * R * Math.cos(anchor.lat * rad), y: (p.lat - anchor.lat) * rad * R };
}

export function zoneRadius(s, now) {
  if (!s.zone) return Infinity;
  const k = Math.max(0, Math.min(1, (now - s.t0) / (s.settings.duration * 1000)));
  return s.zone.r0 - (s.zone.r0 - RULES.zoneMin) * k;
}

const clean = (v, max) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);
const isColor = (c) => Array.isArray(c) && c.length === 3;
const cleanColor = (c) => (isColor(c) ? c.map((n) => Math.max(0, Math.min(255, Math.round(+n) || 0))) : [200, 200, 200]);

export class HostGame {
  // out(msg, toId) : envoie à un joueur, ou à tous si toId est absent.
  constructor(out) {
    this.out = out;
    this.s = {
      phase: 'lobby',
      settings: { mode: 'br', duration: 300, zone: 150, hp: 100, hide: 20, diff: 'normal' },
      players: {}, pos: {}, t0: 0, stormAt: 0, endAt: 0, zone: null, winner: null, winTeam: null, now: Date.now(),
      // Points GPS posés dans le salon (drapeaux de chaque équipe, colline).
      points: { flags: [null, null], hill: null },
      score: [0, 0], flags: null, hill: null,
      // Mode zombies
      anchor: null, zombies: [], items: [], wave: 0, zkills: 0, result: null,
      // Carte du lieu analysé par l'hôte (format compact de arena.js), ou null.
      arena: null, arenaV: 0,
    };
    this.pos = {};
    this.heads = {};   // cap (degrés) des joueurs à distance
    this.mvAt = {};    // heure du dernier déplacement reçu (anti-téléportation)
    this.spots = {};   // position dans un lieu fermé (sans GPS), en m sur la carte
    this.arena = null; // carte décodée
    this.nav = new Map(); // chemins des zombies
    this.crowd = null;    // foule Recast (js/nav.js), facultative : remplace les chemins A*
    this.seen = {};
    this.nextSupply = 0;
    this.zid = 0;
    this.lastChat = {};
    this.zsteps = 0;
    this.timer = setInterval(() => this.tick(), 1000);
    this.ztimer = setInterval(() => this.zTick(), ZOMBIE.tickMs);
  }

  destroy() { clearInterval(this.timer); clearInterval(this.ztimer); this.setCrowd(null); }

  // Partie solo : tout s'arrête pendant un appel ou un changement d'application.
  pause() {
    if (this.pausedAt) return;
    this.pausedAt = Date.now(); clearInterval(this.timer); clearInterval(this.ztimer);
  }

  // Reprise : toutes les échéances sont décalées de la durée de la pause. Renvoie cette durée (ms).
  resume() {
    if (!this.pausedAt) return 0;
    const s = this.s, d = Date.now() - this.pausedAt; this.pausedAt = 0;
    const shift = (o, ...keys) => { for (const k of keys) if (o[k]) o[k] += d; };
    shift(s, 't0', 'endAt', 'stormAt'); shift(this, 'nextSupply', 'nextWave', 'nextSpawn', 'nextGround');
    for (const z of s.zombies) shift(z, 'lastAtk', 'deadAt', 'born', 'next', 'fireAt');
    for (const it of s.items) shift(it, 'until');
    for (const p of Object.values(s.players)) shift(p, 'respawnAt', 'baseAmmoAt', 'radarUntil');
    this.timer = setInterval(() => this.tick(), 1000);
    this.ztimer = setInterval(() => this.zTick(), ZOMBIE.tickMs);
    this.push();
    return d;
  }

  push() {
    this.s.now = Date.now(); this.s.pos = this.pos;
    // Position de chaque joueur sur la carte du lieu : les joueurs à distance y apparaissent
    // en avatar chez les autres, et voient les autres chez eux.
    if (this.arena && this.s.phase !== 'lobby' && MODES[this.s.settings.mode]?.coop) {
      for (const id of Object.keys(this.s.players)) {
        const p = this.s.players[id], q = this.local(id);
        p.mx = Math.round(q.x * 100) / 100; p.my = Math.round(q.y * 100) / 100; p.mh = Math.round(this.heads[id] ?? 0);
      }
    }
    this.out({ t: 'state', s: this.s });
  }
  ev(e) { this.out({ t: 'ev', ...e }); }

  join(id, name, color, isHost = false) {
    if (this.s.players[id]) return true;
    if (this.rejoin(id, name)) return true;
    if (this.s.phase !== 'lobby') { this.out({ t: 'reject', reason: 'La partie a déjà commencé.' }, id); return false; }
    if (Object.keys(this.s.players).length >= Math.min(MAX_PLAYERS, this.s.settings.slots || MAX_PLAYERS)) { this.out({ t: 'reject', reason: 'La partie est pleine.' }, id); return false; }
    this.s.players[id] = {
      name: clean(name, 14) || 'Joueur', color: cleanColor(color), bottom: null, host: isHost, team: this.smallerTeam(),
      caps: 0, hillTime: 0, respawnAt: 0,
      hp: this.s.settings.hp, shield: RULES.shieldMax, alive: true, kills: 0, dmg: 0, heals: RULES.healsStart, place: 0,
      radar: RULES.radarStart, radarUntil: 0,
      ...freshCoop(),
    };
    this.seen[id] = Date.now();
    this.push();
    return true;
  }

  // Contre les zombies, un joueur coupé (réseau, appel) reprend sa place avec le même pseudo.
  rejoin(id, name) {
    const s = this.s, n = clean(name, 14);
    if (!isCoop(s) || !['countdown', 'playing'].includes(s.phase) || !n) return false;
    // Il peut revenir avant que l'hôte ait remarqué la coupure : un invité présent se signale toutes les 4 s.
    const old = Object.keys(s.players).find((k) => { const p = s.players[k]; return !p.host && p.name === n && (p.gone || Date.now() - (this.seen[k] || 0) > 9000); });
    if (!old) return false;
    if (!s.players[old].gone) this.leave(old);
    if (s.phase === 'ended') return false;
    const p = s.players[old]; delete s.players[old]; s.players[id] = p;
    for (const m of [this.spots, this.heads]) if (m[old]) { m[id] = m[old]; delete m[old]; }
    p.gone = false; p.respawnAt = this.rules.oneLife ? 0 : Date.now() + this.rules.respawn * 1000;
    this.seen[id] = Date.now();
    this.push();
    return true;
  }

  smallerTeam() {
    const n = [0, 0];
    for (const p of Object.values(this.s.players)) n[p.team ? 1 : 0]++;
    return n[1] < n[0] ? 1 : 0;
  }

  leave(id) {
    const p = this.s.players[id];
    if (!p) return;
    if (this.s.phase === 'lobby') {
      delete this.s.players[id];
    } else if (p.alive) {
      p.gone = true;
      this.eliminate(id, null, 'left');
    } else {
      p.gone = true;
      p.respawnAt = 0;
    }
    delete this.pos[id]; delete this.seen[id];
    this.push();
  }

  handle(id, m) {
    const p = this.s.players[id];
    if (!p || !m) return;
    this.seen[id] = Date.now();
    switch (m.t) {
      case 'color':
        if (this.s.phase === 'lobby') { p.color = cleanColor(m.color); p.bottom = null; this.push(); }
        break;
      case 'outfit': {
        // Tenue scannée (haut + bas). Un joueur peut scanner la tenue d'un autre.
        const target = this.s.players[m.target] || p;
        if (this.s.phase === 'lobby' && isColor(m.top)) {
          target.color = cleanColor(m.top); target.bottom = isColor(m.bottom) ? cleanColor(m.bottom) : null;
          this.push();
        }
        break;
      }
      case 'name':
        if (this.s.phase === 'lobby') { p.name = clean(m.name, 14) || p.name; this.push(); }
        break;
      case 'pos':
        if (Number.isFinite(m.lat) && Number.isFinite(m.lon)) this.pos[id] = { lat: m.lat, lon: m.lon };
        break;
      case 'look':
        // Cap du joueur sur place : les premiers zombies d'une partie solo arrivent devant lui.
        if (Number.isFinite(m.h)) this.heads[id] = ((m.h % 360) + 360) % 360;
        break;
      case 'team':
        if (this.s.phase === 'lobby') { p.team = m.team === 1 ? 1 : 0; this.push(); }
        break;
      case 'point':
        // Pose d'un point GPS : drapeau de sa propre équipe, ou colline.
        if (this.s.phase === 'lobby' && Number.isFinite(m.lat) && Number.isFinite(m.lon)) {
          const pt = { lat: m.lat, lon: m.lon };
          if (m.kind === 'flag') this.s.points.flags[p.team ? 1 : 0] = pt;
          else if (m.kind === 'hill') this.s.points.hill = pt;
          this.push();
        }
        break;
      case 'chat': {
        // Chat écrit : relayé à tout le salon (1 message par seconde au plus).
        // Texte brut (l'affichage échappe le HTML) : on retire seulement les caractères de contrôle.
        const text = String(m.text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 140);
        const now = Date.now();
        if (!text || now - (this.lastChat[id] || 0) < 1000) break;
        this.lastChat[id] = now;
        this.ev({ e: 'chat', id, name: p.name, text, quick: !!m.quick });
        break;
      }
      case 'hit': this.onHit(id, m); break;
      case 'zhit': this.onZombieHit(id, m); break;
      case 'pick': this.onPick(id, m.item, true); break;
      case 'base':
        // Base personnelle (gardée dans le téléphone du joueur), envoyée à l'hôte.
        if (Number.isFinite(m.lat) && Number.isFinite(m.lon)) { p.base = { lat: m.lat, lon: m.lon }; this.push(); }
        else if (m.lat === null) { p.base = null; this.push(); }
        break;
      case 'arena': {
        // Seul l'hôte analyse le lieu ; les invités reçoivent la carte avec l'état du salon.
        if (!p.host || this.s.phase !== 'lobby') break;
        const a = m.arena === null ? null : decodeArena(m.arena);
        if (m.arena !== null && !a) break;
        this.arena = a; this.s.arena = a ? encodeArena(a) : null; this.s.arenaV++;
        this.spots = {};
        this.push();
        break;
      }
      case 'spot':
        // Invité aligné à côté de l'hôte (lieu fermé) : sa position sur la carte.
        if (this.arena && Number.isFinite(m.x) && Number.isFinite(m.y)) {
          const q = nearestWalkable(this.arena, m.x, m.y);
          this.spots[id] = { x: q.x, y: q.y };
        }
        break;
      case 'remote':
        // Joueur à distance : il n'est pas dans le lieu, il joue dans la carte de l'hôte (joystick).
        // (L'hôte aussi, sur une carte intégrée : personne n'est « sur place ».)
        if (this.s.phase === 'lobby' && (!p.host || isBuiltin(this.arena))) { p.remote = !!m.on; this.push(); }
        break;
      case 'mv': {
        // Déplacement d'un joueur à distance : vérifié par l'hôte (vitesse, murs, meubles).
        if (!p.remote || !this.arena || !['countdown', 'playing'].includes(this.s.phase) || !p.alive) break;
        if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) break;
        const now = Date.now(), prev = this.local(id);
        const dt = Math.min(2, (now - (this.mvAt[id] || now - 250)) / 1000);
        let { x, y } = m;
        const d = Math.hypot(x - prev.x, y - prev.y), max = moveSpeed(this.arena) * (this.rules.walk / 100) * 1.6 * dt + 0.3;
        if (d > max) { x = prev.x + ((x - prev.x) / d) * max; y = prev.y + ((y - prev.y) / d) * max; }
        const q = walkable(this.arena, x, y) ? { x, y } : nearestWalkable(this.arena, x, y);
        this.spots[id] = { x: q.x, y: q.y }; this.mvAt[id] = now;
        if (Number.isFinite(m.h)) this.heads[id] = ((m.h % 360) + 360) % 360;
        break;
      }
      case 'heal': this.onHeal(id); break;
      case 'radar': this.onRadar(id); break;
      default: break;
    }
  }

  setSettings(st) {
    if (this.s.phase !== 'lobby') return;
    if (st.mode !== undefined && !MODES[st.mode]) delete st.mode;
    if (st.diff !== undefined && !DIFFICULTY[st.diff]) delete st.diff;
    if (st.rules !== undefined) st.rules = cleanRules(st.rules);
    Object.assign(this.s.settings, st);
    this.push();
  }

  // Ce qui manque pour lancer la partie, ou null.
  startProblem(center) {
    const s = this.s, ids = Object.keys(s.players);
    if (isCoop(s)) return ids.length < 1 ? 'Aucun joueur.' : null; // jouable seul
    if (ids.length < 2) return 'Il faut au moins 2 joueurs.';
    if (!isTeamMode(s)) return null;
    const mode = s.settings.mode;
    const pts = s.points;
    if (!center && ((mode === 'ctf' && (!pts.flags[0] || !pts.flags[1])) || (mode === 'koth' && !pts.hill))) {
      return 'GPS indisponible : pose les points de l\'objectif ou active la localisation.';
    }
    return null;
  }

  // center : { lat, lon } de l'hôte si la zone GPS est activée, sinon null.
  start(center) {
    const s = this.s;
    const ids = Object.keys(s.players);
    if (s.phase !== 'lobby' || this.startProblem(center)) return false;
    for (const id of ids) {
      Object.assign(s.players[id], { ...this.freshLife(), alive: true, kills: 0, dmg: 0, place: 0, caps: 0, hillTime: 0, respawnAt: 0, radar: RULES.radarStart, radarUntil: 0, ...freshCoop() });
    }
    const now = Date.now();
    const team = isTeamMode(s);
    s.t0 = now + s.settings.hide * 1000;
    s.endAt = s.t0 + s.settings.duration * 1000;
    const coop = isCoop(s);
    s.zone = !team && !coop && center && s.settings.zone > 0 ? { lat: center.lat, lon: center.lon, r0: s.settings.zone } : null;
    s.stormAt = s.endAt + (s.zone ? RULES.stormDelayWithZone : 0);
    s.score = [0, 0]; s.flags = null; s.hill = null;
    s.anchor = coop && center ? { lat: center.lat, lon: center.lon } : null;
    // Lieu analysé : on garde l'ancre GPS du scan (lieu ouvert) pour que la carte tombe au bon endroit.
    if (coop && this.arena?.anchor && this.arena.kind === 'outdoor') s.anchor = { ...this.arena.anchor };
    if (!this.arena) for (const p of Object.values(s.players)) p.remote = false; // à distance : seulement avec une carte
    s.zombies = []; s.items = []; s.wave = coop ? this.rules.first - 1 : 0; s.zkills = 0; s.result = null;
    if (isBuiltin(this.arena)) { this.spots = {}; for (const p of Object.values(s.players)) p.remote = true; } // carte intégrée : tout le monde part de l'entrée, au joystick
    this.waveLeft = 0; this.bossDue = false; this.nextSpawn = 0; this.nextWave = s.t0 + 3000; this.nextGround = s.t0 + this.rules.item * 1000;
    if (team) {
      // Équipe vide : on rééquilibre.
      const byTeam = [ids.filter((id) => !s.players[id].team), ids.filter((id) => s.players[id].team)];
      if (!byTeam[0].length) s.players[byTeam[1][0]].team = 0;
      else if (!byTeam[1].length) s.players[byTeam[0][0]].team = 1;
      const pts = s.points;
      if (s.settings.mode === 'ctf') {
        s.flags = [0, 1].map((t) => {
          const base = pts.flags[t] || offsetPos(center, t ? -OBJ.flagSpacing : OBJ.flagSpacing, 0);
          return { base, at: base, state: 'base', carrier: null, droppedAt: 0 };
        });
      } else {
        const c = pts.hill || center;
        s.hill = { lat: c.lat, lon: c.lon, r: OBJ.hillRadius, owner: -1, contested: false };
      }
    }
    s.winner = null; s.winTeam = null;
    s.phase = 'countdown';
    this.nextSupply = s.t0 + RULES.supplyEvery;
    this.pos = {};
    this.push();
    return true;
  }

  toLobby() {
    const s = this.s;
    s.phase = 'lobby'; s.winner = null; s.winTeam = null; s.zone = null;
    s.score = [0, 0]; s.flags = null; s.hill = null;
    s.zombies = []; s.items = []; s.wave = 0; s.zkills = 0; s.result = null; s.anchor = null;
    for (const [id, p] of Object.entries(s.players)) {
      if (p.gone) delete s.players[id];
      else Object.assign(p, { hp: s.settings.hp, shield: RULES.shieldMax, alive: true, kills: 0, dmg: 0, heals: RULES.healsStart, place: 0, caps: 0, hillTime: 0, respawnAt: 0, radar: RULES.radarStart, radarUntil: 0, ...freshCoop() });
    }
    this.push();
  }

  onHit(from, m) {
    const s = this.s;
    if (s.phase !== 'playing' || from === m.target || isCoop(s)) return;
    const a = s.players[from], v = s.players[m.target];
    if (!a?.alive || !v?.alive || !WEAPONS[m.weapon]) return;
    if (isTeamMode(s) && a.team === v.team) return; // pas de tir allié
    const amount = Math.max(1, Math.min(RULES.maxDmgPerHit, Math.round(+m.dmg) || 0));
    const dealt = this.damage(m.target, amount, from, m.weapon, !!m.head);
    a.dmg += dealt;
    this.push();
  }

  onHeal(id) {
    const p = this.s.players[id];
    if (this.s.phase !== 'playing' || !p.alive || p.heals <= 0 || p.hp >= this.s.settings.hp) return;
    p.heals--;
    p.hp = Math.min(this.s.settings.hp, p.hp + RULES.healAmount);
    this.ev({ e: 'heal', id });
    this.push();
  }

  // Scan radar : pendant RULES.radarTime, le joueur voit les ennemis.
  // Les joueurs repérés sont prévenus (événement radar).
  onRadar(id) {
    const p = this.s.players[id], now = Date.now();
    if (this.s.phase !== 'playing' || !p.alive || !(p.radar > 0) || p.radarUntil > now) return;
    p.radar--;
    p.radarUntil = now + RULES.radarTime;
    this.ev({ e: 'radar', id, until: p.radarUntil });
    this.push();
  }

  damage(id, amount, from, cause, head) {
    const p = this.s.players[id];
    if (!p?.alive) return 0;
    let left = amount;
    const abs = Math.min(p.shield, left); p.shield -= abs; left -= abs;
    const lost = Math.min(p.hp, left); p.hp -= lost;
    const killed = p.hp <= 0;
    this.ev({ e: 'hurt', victim: id, from, amount: abs + lost, cause, head, killed });
    if (killed) this.eliminate(id, from, cause, head);
    return abs + lost;
  }

  eliminate(id, from, cause, head = false) {
    const s = this.s, p = s.players[id];
    if (!p.alive) return;
    p.alive = false; p.hp = 0; p.shield = 0;
    const team = isTeamMode(s);
    if (isCoop(s)) {
      p.secretFail = true;
      p.respawnAt = p.gone || this.rules.oneLife ? 0 : Date.now() + this.rules.respawn * 1000;
      this.ev({ e: 'kill', victim: id, killer: null, cause, head: false });
      // Défaite quand plus personne n'est debout.
      const standing = Object.values(s.players).filter((q) => q.alive && !q.gone).length;
      if (!standing && s.phase === 'playing') { s.result = 'lose'; s.phase = 'ended'; }
      return;
    }
    if (team) {
      p.respawnAt = p.gone ? 0 : Date.now() + OBJ.respawn;
      this.dropFlag(id);
    } else {
      p.place = Object.values(s.players).filter((q) => q.alive).length + 1;
    }
    const k = from ? s.players[from] : null;
    if (k && k.alive) {
      k.kills++;
      k.shield = Math.min(RULES.shieldMax, k.shield + RULES.killShield);
      k.heals = Math.min(RULES.healsMax, k.heals + 1);
      k.radar = Math.min(RULES.radarMax, (k.radar || 0) + 1);
    }
    this.ev({ e: 'kill', victim: id, killer: k ? from : null, cause, head });
    if (!team) this.checkEnd(id);
  }

  // Fin de partie dès qu'il reste un seul joueur (lastDead : dernier éliminé,
  // déclaré vainqueur si tout le monde tombe en même temps).
  checkEnd(lastDead) {
    const s = this.s;
    if (s.phase !== 'playing' || isTeamMode(s) || isCoop(s)) return;
    const alive = Object.keys(s.players).filter((pid) => s.players[pid].alive);
    if (alive.length > 1) return;
    s.winner = alive[0] || lastDead || null;
    if (s.winner) s.players[s.winner].place = 1;
    s.phase = 'ended';
  }

  tick() {
    const s = this.s, now = Date.now();
    // Joueurs qui ne répondent plus (téléphone verrouillé, réseau coupé…).
    for (const [id, p] of Object.entries(s.players)) {
      if (!p.host && !p.gone && now - (this.seen[id] || 0) > 20000) this.leave(id);
    }
    if (s.phase === 'countdown' && now >= s.t0) { s.phase = 'playing'; this.checkEnd(null); }
    if (s.phase === 'playing' && isCoop(s)) {
      this.tickCoop(now);
    } else if (s.phase === 'playing' && isTeamMode(s)) {
      this.tickObjective(now);
    } else if (s.phase === 'playing') {
      const ids = Object.keys(s.players);
      if (s.zone) {
        const r = zoneRadius(s, now);
        for (const id of ids) {
          if (s.phase !== 'playing') break;
          const pos = this.pos[id];
          if (pos && s.players[id].alive && distanceM(pos, s.zone) > r) this.damage(id, RULES.zoneDps, null, 'zone', false);
        }
      }
      if (now >= s.stormAt) {
        for (const id of ids) {
          if (s.phase !== 'playing') break;
          this.damage(id, RULES.stormDps, null, 'storm', false);
        }
      }
      if (s.phase === 'playing') this.supply(now);
    }
    this.push();
  }

  // Ravitaillement périodique des joueurs en vie.
  supply(now) {
    const s = this.s;
    if (now < this.nextSupply) return;
    this.nextSupply = now + RULES.supplyEvery;
    for (const p of Object.values(s.players)) {
      if (!p.alive) continue;
      p.heals = Math.max(p.heals, Math.min(RULES.healsMax, p.heals + 1));
      p.radar = Math.min(RULES.radarMax, (p.radar || 0) + 1);
    }
    this.ev({ e: 'supply' });
  }

  // ---------- Modes à objectif ----------
  near(id, pt, r) {
    const pos = this.pos[id];
    return !!(pos && pt && distanceM(pos, pt) <= r);
  }

  endTeams(winTeam) {
    const s = this.s;
    s.winTeam = winTeam;
    s.phase = 'ended';
  }

  dropFlag(id) {
    const s = this.s;
    if (!s.flags) return;
    for (let t = 0; t < 2; t++) {
      const f = s.flags[t];
      if (f.carrier !== id) continue;
      f.carrier = null; f.state = 'dropped'; f.droppedAt = Date.now();
      f.at = this.pos[id] || f.at;
      this.ev({ e: 'flag', act: 'drop', team: t, by: id });
    }
  }

  tickObjective(now) {
    const s = this.s;
    // Réapparition
    for (const [id, p] of Object.entries(s.players)) {
      if (!p.alive && !p.gone && p.respawnAt && now >= p.respawnAt) {
        Object.assign(p, { alive: true, hp: s.settings.hp, shield: RULES.shieldMax, heals: Math.max(p.heals, RULES.healsStart), respawnAt: 0 });
        this.ev({ e: 'respawn', id });
      }
    }
    this.supply(now);
    const alive = Object.keys(s.players).filter((id) => s.players[id].alive);
    if (s.flags) this.tickFlags(now, alive);
    if (s.hill) this.tickHill(alive);
    if (s.phase === 'playing' && now >= s.endAt) {
      this.endTeams(s.score[0] === s.score[1] ? -1 : s.score[0] > s.score[1] ? 0 : 1);
    }
  }

  tickFlags(now, alive) {
    const s = this.s, R = OBJ.flagRadius;
    for (let t = 0; t < 2; t++) {
      const f = s.flags[t];
      if (f.state === 'carried') {
        const c = s.players[f.carrier];
        if (!c?.alive) { this.dropFlag(f.carrier); continue; }
        if (this.pos[f.carrier]) f.at = this.pos[f.carrier];
        // Capture : le porteur atteint sa base alors que son propre drapeau y est.
        const own = s.flags[c.team];
        if (own.state === 'base' && this.near(f.carrier, own.base, R)) {
          s.score[c.team]++; c.caps++;
          this.ev({ e: 'flag', act: 'capture', team: t, by: f.carrier });
          Object.assign(f, { at: f.base, state: 'base', carrier: null, droppedAt: 0 });
          if (s.score[c.team] >= OBJ.flagCaptures) { this.endTeams(c.team); return; }
        }
        continue;
      }
      if (f.state === 'dropped' && now - f.droppedAt > OBJ.flagReturn) {
        Object.assign(f, { at: f.base, state: 'base', droppedAt: 0 });
        this.ev({ e: 'flag', act: 'return', team: t, by: null });
        continue;
      }
      const here = alive.filter((id) => this.near(id, f.at, R));
      if (f.state === 'dropped') {
        const mate = here.find((id) => s.players[id].team === t);
        if (mate) {
          Object.assign(f, { at: f.base, state: 'base', droppedAt: 0 });
          this.ev({ e: 'flag', act: 'return', team: t, by: mate });
          continue;
        }
      }
      const thief = here.find((id) => s.players[id].team !== t);
      if (thief) {
        Object.assign(f, { state: 'carried', carrier: thief, droppedAt: 0 });
        this.ev({ e: 'flag', act: 'take', team: t, by: thief });
      }
    }
  }

  tickHill(alive) {
    const s = this.s, h = s.hill;
    const on = alive.filter((id) => this.near(id, h, h.r));
    const teams = new Set(on.map((id) => s.players[id].team));
    const owner = teams.size === 1 ? [...teams][0] : -1;
    const contested = teams.size > 1;
    if (owner !== h.owner || contested !== h.contested) {
      this.ev({ e: 'hill', team: owner, contested });
      h.owner = owner; h.contested = contested;
    }
    if (owner >= 0) {
      s.score[owner]++;
      for (const id of on) s.players[id].hillTime++;
      if (s.score[owner] >= OBJ.hillTarget) this.endTeams(owner);
    }
  }

  // ---------- Mode zombies (coopération) ----------
  diff() { return DIFFICULTY[this.s.settings.diff] || DIFFICULTY.normal; }

  // Règles choisies par l'hôte (écran Réglages), valeurs d'origine sinon. Contre les zombies seulement.
  get rules() {
    const r = isCoop(this.s) ? this.s.settings.rules : null;
    if (!r) return RULE_DEFAULTS;
    if (this.rulesOf !== r) { this.rulesOf = r; this.rulesFull = fullRules(r); }
    return this.rulesFull;
  }
  zspeed() { return this.diff().speed * this.rules.zspeed / 100; }
  freshLife() { const R = this.rules; return { hp: this.s.settings.hp, shield: R.shield, heals: R.heals }; }

  // Foule Recast prête (ou null pour revenir au calcul A*).
  setCrowd(c) { if (this.crowd !== c) this.crowd?.destroy(); this.crowd = c; this.nav.clear(); }

  // Un seul joueur dans la partie : réglages SOLO.
  solo() { return Object.values(this.s.players).filter((p) => !p.gone).length === 1; }

  // Nombre de zombies et dégâts : seul, en duo, en trio, ou réglages normaux du salon libre.
  squad() { return this.solo() ? SOLO : (this.s.settings.slots && SQUADS[Object.values(this.s.players).filter((p) => !p.gone).length]) || ZOMBIE; }

  // Position d'un joueur en mètres autour de l'ancre (0,0 sans GPS).
  local(id) {
    const s = this.s, a = this.arena;
    if (a && s.players[id]?.remote) return this.spots[id] || (s.players[id].host ? a.spot : null) || this.guestSpot(id);
    if (a && (a.kind === 'indoor' || !s.anchor || !this.pos[id])) {
      // Lieu fermé (ou sans GPS) : position d'alignement ; l'hôte est là où il a fini l'analyse.
      return this.spots[id] || (s.players[id]?.host ? a.spot : null) || this.guestSpot(id);
    }
    return s.anchor && this.pos[id] ? toLocal(s.anchor, this.pos[id]) : { x: 0, y: 0 };
  }

  // Invité non aligné : placé à côté de l'hôte, sur une case libre.
  guestSpot(id) {
    const a = this.arena, base = a.spot || { x: 0, y: 0 };
    const i = Object.keys(this.s.players).indexOf(id);
    const ang = (i * 2.1) % (Math.PI * 2);
    return nearestWalkable(a, base.x + Math.cos(ang) * 0.8, base.y + Math.sin(ang) * 0.8);
  }

  baseLocal(p) {
    const s = this.s;
    if (!p.base) return null;
    if (!s.anchor) return null;
    return toLocal(s.anchor, p.base);
  }

  addXp(id, amount, why) {
    const p = this.s.players[id];
    if (!p || amount <= 0) return;
    p.xp += amount;
    this.ev({ e: 'xp', id, amount, why });
  }

  // Avance la mission du joueur. kind : 'kill' | 'head' | 'pick'.
  progress(id, kind) {
    const p = this.s.players[id];
    const m = MISSIONS[p?.mission];
    if (!m) return;
    if (m.kind === kind || (m.kind === 'kill' && kind === 'head')) p.mprog++;
    if (p.mprog >= m.n) {
      this.ev({ e: 'mission', id, i: p.mission, xp: m.xp });
      this.addXp(id, m.xp, 'mission');
      p.mission++; p.mprog = 0;
    }
  }

  onZombieHit(from, m) {
    const s = this.s, a = s.players[from];
    if (s.phase !== 'playing' || !isCoop(s) || !a?.alive || !WEAPONS[m.weapon]) return;
    const z = s.zombies.find((q) => q.id === m.zid);
    const R = this.rules;
    if (!z || z.dead || (R.headOnly && !m.head && !ZOMBIE.kinds[z.kind].fly)) return;
    const most = RULES.maxDmgPerHit * (R.dmg / 100) * Math.max(1, R.head / 200);
    const amount = Math.max(1, Math.min(most, Math.round(+m.dmg) || 0));
    const dealt = Math.min(z.hp, amount);
    z.hp -= dealt; a.dmg += dealt;
    if (z.fireAt) { z.fireAt = 0; z.next = Date.now() + 1500; this.ev({ e: 'dstop', zid: z.id }); } // touché : le drone perd sa cible
    if (z.hp <= 0) this.killZombie(z, from, !!m.head && !ZOMBIE.kinds[z.kind].fly);
    else this.ev({ e: 'zhurt', zid: z.id, by: from, amount: dealt, head: !!m.head });
    this.push();
  }

  killZombie(z, by, head) {
    const s = this.s, k = ZOMBIE.kinds[z.kind], p = s.players[by];
    z.dead = true; z.hp = 0; z.deadAt = Date.now(); z.vx = 0; z.vy = 0; z.state = 'dead';
    s.zkills++;
    if (p) { p.zk++; p.kills++; }
    this.ev({ e: 'zkill', zid: z.id, by, head, kind: z.kind });
    if (p) {
      this.addXp(by, k.xp + (head ? ZOMBIE.headXp : 0), head ? 'head' : 'kill');
      this.progress(by, head ? 'head' : 'kill');
    }
    if (z.kind === 'boss' || Math.random() < this.rules.drop / 100) this.spawnItem(z.x, z.y);
  }

  spawnItem(x, y, kind) {
    const s = this.s;
    if (s.items.length >= ITEMS.max) return;
    const kinds = Object.keys(ITEMS.kinds);
    kind ||= kinds[Math.floor(Math.random() * kinds.length)];
    if (this.arena && !walkable(this.arena, x, y)) ({ x, y } = nearestWalkable(this.arena, x, y));
    s.items.push({ id: ++this.zid, kind, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, until: Date.now() + this.rules.itemLife * 1000 });
  }

  // Ramassage. aimed : le joueur a visé l'objet (distance plus large).
  onPick(id, itemId, aimed = false) {
    const s = this.s, p = s.players[id];
    if (s.phase !== 'playing' || !isCoop(s) || !p?.alive) return;
    const i = s.items.findIndex((q) => q.id === itemId);
    if (i < 0) return;
    const it = s.items[i], me = this.local(id);
    if (Math.hypot(it.x - me.x, it.y - me.y) > (aimed ? ITEMS.aimPickup : ITEMS.pickupRadius)) return;
    s.items.splice(i, 1);
    const def = ITEMS.kinds[it.kind];
    if (def.hp) p.hp = Math.min(s.settings.hp, p.hp + def.hp);
    if (def.shield) p.shield = Math.min(RULES.shieldMax, p.shield + def.shield);
    this.ev({ e: 'pick', id, kind: it.kind, item: it.id });
    if (def.xp) this.addXp(id, def.xp, 'item');
    this.progress(id, 'pick');
    this.push();
  }

  spawnZombie(now) {
    const s = this.s;
    const alive = Object.keys(s.players).filter((id) => s.players[id].alive);
    if (!alive.length) return;
    const nearId = alive[Math.floor(Math.random() * alive.length)], near = this.local(nearId);
    const solo = this.solo(), arc = solo ? SOLO.front[s.wave - 1] : undefined, h = this.heads[nearId] ?? 0;
    const { spawnMin, spawnMax } = solo ? SOLO : ZOMBIE;
    const ang = arc ? (h + (Math.random() * 2 - 1) * arc) * Math.PI / 180 : Math.random() * Math.PI * 2;
    const r = spawnMin + Math.random() * (spawnMax - spawnMin);
    // Sur la carte du lieu : dans la zone, loin des joueurs, caché derrière un obstacle si possible.
    const at = this.arena ? spawnPoint(this.arena, alive.map((id) => this.local(id)), Math.random, arc ? { ...near, h, arc } : null, isBuiltin(this.arena) ? BUILTIN.spawnMax : undefined) : { x: near.x + Math.sin(ang) * r, y: near.y + Math.cos(ang) * r };
    const w = s.wave;
    const R = this.rules, roll = Math.random();
    const brute = 0.15 * R.brute / 100, run = (w >= 5 ? 0.25 : 0.4) * R.run / 100;
    const flying = s.zombies.filter((z) => z.kind === 'drone' && !z.dead).length;
    const drone = w >= ZOMBIE.droneWave && flying < ZOMBIE.droneMax && Math.random() < ZOMBIE.droneShare * R.drone / 100;
    const kind = this.bossDue ? 'boss' : drone ? 'drone' : w >= 5 && roll < brute ? 'brute' : w >= 3 && roll < brute + run ? 'runner' : 'walker';
    this.bossDue = false;
    const def = ZOMBIE.kinds[kind];
    const hp = Math.round((def.hp + ZOMBIE.hpPerWave * Math.max(0, w - 1)) * this.diff().hp * (R.zhp / 100) * (kind === 'boss' ? R.bossHp / 100 : 1));
    s.zombies.push({
      id: ++this.zid, kind, x: at.x, y: at.y,
      vx: 0, vy: 0, hp, max: hp, state: 'walk', target: null, lastAtk: 0, dead: false, deadAt: 0, born: now,
    });
  }

  // Prochain point du chemin A* vers p, ou p lui-même en ligne droite.
  // Chemin gardé côté hôte (pas envoyé sur le réseau), recalculé chaque seconde.
  nextStep(z, p, now) {
    let nav = this.nav.get(z.id);
    if (!nav || now - nav.at > 1000 || nav.target !== p.id) { nav = { path: findPath(this.arena, z, p), at: now, target: p.id }; this.nav.set(z.id, nav); }
    while (nav.path.length > 1 && Math.hypot(nav.path[0].x - z.x, nav.path[0].y - z.y) < 0.15) nav.path.shift();
    return nav.path.length > 1 ? nav.path[0] : p;
  }

  // Drone : s'approche en suivant les rues, puis tourne autour de sa cible à distance et tire.
  fly(z, def, best, bd, now, dt) {
    const sp = def.speed * this.zspeed(), a = this.arena, sees = !a || wallBetween(a, z, best) === null;
    let gx, gy, v = sp;
    if (sees && bd <= def.range) {
      z.state = 'attack'; z.next ||= now + 900;
      const ux = (z.x - best.x) / (bd || 1), uy = (z.y - best.y) / (bd || 1), side = z.turn || (z.turn = z.id % 2 ? 1 : -1);
      const pull = Math.max(-1, Math.min(1, (def.keep - bd) / 2)), n = Math.hypot(pull, 0.6);
      gx = (ux * pull - uy * side * 0.6) / n; gy = (uy * pull + ux * side * 0.6) / n; v = sp * (z.fireAt ? 0.15 : 0.5); // presque immobile en visant
      if (!z.fireAt && now >= z.next) { z.fireAt = now + def.charge; this.ev({ e: 'dcharge', zid: z.id, victim: best.id }); }
      else if (z.fireAt && now >= z.fireAt) {
        z.fireAt = 0; z.next = now + def.every;
        this.ev({ e: 'dshot', zid: z.id, victim: best.id });
        if (this.rules.zdmg > 0) this.damage(best.id, Math.max(1, Math.round(def.dmg * this.diff().dmg * (this.squad().dmg ?? 1) * this.rules.zdmg / 100)), null, 'zombie', false);
      }
    } else {
      if (z.fireAt) { z.fireAt = 0; z.next = now + 700; this.ev({ e: 'dstop', zid: z.id }); }
      z.state = 'walk';
      const g = a ? this.nextStep(z, best, now) : best, d = Math.hypot(g.x - z.x, g.y - z.y) || 1e-6;
      gx = (g.x - z.x) / d; gy = (g.y - z.y) / d; v = Math.min(sp, d / dt);
    }
    const nx = z.x + gx * v * dt, ny = z.y + gy * v * dt;
    if (!a || walkable(a, nx, ny)) { z.x = nx; z.y = ny; z.vx = gx * v; z.vy = gy * v; }
    else { z.vx = 0; z.vy = 0; z.turn = -(z.turn || 1); }
  }

  // Simulation des zombies (4 fois par seconde).
  zTick() {
    const s = this.s;
    if (s.phase !== 'playing' || !isCoop(s)) return;
    const now = Date.now(), dt = ZOMBIE.tickMs / 1000;
    // Vagues
    const living = s.zombies.filter((z) => !z.dead);
    if (this.waveLeft <= 0 && !living.length && now >= this.nextWave) {
      s.wave++;
      const { firstWave, perWave } = this.squad();
      this.waveLeft = Math.max(1, Math.round((firstWave + perWave * (s.wave - 1)) * this.diff().count * this.rules.zcount / 100));
      this.nextSpawn = now;
      this.bossDue = this.rules.boss > 0 && s.wave % this.rules.boss === 0;
      if (this.bossDue) this.waveLeft++;
      this.ev({ e: 'wave', n: s.wave, count: this.waveLeft, boss: this.bossDue });
      if (s.wave === STORY.secretWave && this.rules.first === 1) {
        for (const [pid, p] of Object.entries(s.players)) {
          if (p.alive && !p.gone && !p.secretFail && !p.secret) { p.secret = true; this.ev({ e: 'secret', id: pid, n: 1 }); }
        }
      }
    }
    const cap = this.arena ? maxAliveFor(this.arena, this.rules.max) : this.rules.max;
    if (this.waveLeft > 0 && now >= this.nextSpawn && living.length < cap) {
      this.spawnZombie(now); this.waveLeft--; this.nextSpawn = now + this.rules.gap * 1000;
      if (this.waveLeft <= 0) this.nextWave = Infinity;
    }
    // Déplacement et attaques
    const players = Object.keys(s.players).filter((id) => s.players[id].alive).map((id) => ({ id, ...this.local(id) }));
    for (const z of s.zombies) {
      if (z.dead) continue;
      const def = ZOMBIE.kinds[z.kind];
      let best = null, bd = Infinity;
      for (const p of players) { const d = Math.hypot(p.x - z.x, p.y - z.y); if (d < bd) { bd = d; best = p; } }
      if (!best) { z.vx = 0; z.vy = 0; z.state = 'idle'; z.target = null; continue; }
      z.target = best.id;
      if (def.fly) { this.fly(z, def, best, bd, now, dt); if (s.phase !== 'playing') return; continue; }
      // Pas de coup à travers un mur.
      const walled = this.arena && bd <= ZOMBIE.attackRange && wallBetween(this.arena, z, best) !== null;
      if (bd > ZOMBIE.attackRange || walled) {
        const sp = def.speed * this.zspeed();
        if (this.crowd) { z.state = 'walk'; this.crowd.want(z, best, sp); continue; }
        // Vers le joueur, ou vers le prochain point du chemin qui contourne les obstacles.
        let goal = best, gd = bd;
        if (this.arena) {
          goal = this.nextStep(z, best, now); if (goal !== best) gd = Math.hypot(goal.x - z.x, goal.y - z.y) || 1e-6;
        }
        z.vx = ((goal.x - z.x) / gd) * sp; z.vy = ((goal.y - z.y) / gd) * sp;
        const step = goal === best ? Math.max(0, Math.min(sp * dt, bd - ZOMBIE.attackRange * 0.8)) : Math.min(sp * dt, gd);
        z.x += (z.vx / sp) * step; z.y += (z.vy / sp) * step;
        z.state = 'walk';
      } else {
        // Le premier coup part après un court élan : le joueur a le temps de réagir.
        if (z.state !== 'attack') z.lastAtk = Math.max(z.lastAtk, now - ZOMBIE.attackEvery + ZOMBIE.windup);
        z.vx = 0; z.vy = 0; z.state = 'attack';
        // En foule, le premier rang avance encore un peu en frappant : il laisse la place aux suivants.
        if (this.crowd && bd > ZOMBIE.attackRange * 0.6 && !walled) this.crowd.want(z, best, def.speed * this.zspeed()); else this.crowd?.hold(z);
        if (now - z.lastAtk >= ZOMBIE.attackEvery) {
          z.lastAtk = now;
          this.ev({ e: 'zattack', zid: z.id, victim: best.id });
          const hurt = Math.round(def.dmg * this.diff().dmg * (this.squad().dmg ?? 1) * this.rules.zdmg / 100);
          if (this.rules.zdmg > 0) this.damage(best.id, Math.max(1, hurt), null, 'zombie', false);
          if (s.phase !== 'playing') return;
        }
      }
    }
    this.crowd?.step(s.zombies, dt);
    // Corps et objets expirés
    s.zombies = s.zombies.filter((z) => !z.dead || now - z.deadAt < ZOMBIE.corpseMs);
    if (this.nav.size > s.zombies.length) { const ids = new Set(s.zombies.map((z) => z.id)); for (const k of this.nav.keys()) if (!ids.has(k)) this.nav.delete(k); }
    s.items = s.items.filter((it) => it.until > now);
    if (s.wave > 0 && !s.zombies.some((z) => !z.dead) && this.waveLeft <= 0 && this.nextWave === Infinity) {
      this.nextWave = now + this.rules.pause * 1000;
      this.ev({ e: 'waveclear', n: s.wave, next: this.nextWave });
    }
    // Ramassage automatique en marchant
    for (const p of players) {
      for (const it of [...s.items]) {
        if (Math.hypot(it.x - p.x, it.y - p.y) <= (isBuiltin(this.arena) ? BUILTIN.pickup : ITEMS.pickupRadius)) this.onPick(p.id, it.id);
      }
    }
    if (++this.zsteps % ZOMBIE.pushEvery === 0) this.push();
  }

  // Chaque seconde : réapparition, base, objets au sol, fin de partie.
  tickCoop(now) {
    const s = this.s;
    for (const [id, p] of Object.entries(s.players)) {
      if (!p.alive && !p.gone && p.respawnAt && now >= p.respawnAt) {
        const life = this.freshLife(); Object.assign(p, { ...life, alive: true, heals: Math.max(p.heals, life.heals), respawnAt: 0 });
        this.ev({ e: 'respawn', id });
      }
      if (!p.alive) continue;
      if (this.rules.regen) p.hp = Math.min(s.settings.hp, p.hp + this.rules.regen);
      // Base : soin progressif et munitions.
      const b = this.baseLocal(p);
      const me = this.local(id);
      const atBase = !!(b && this.pos[id] && Math.hypot(b.x - me.x, b.y - me.y) <= BASE.radius);
      if (atBase !== !!p.atBase) { p.atBase = atBase; if (atBase) this.ev({ e: 'atbase', id }); }
      // Mission secrète : revenir à sa base après l'avoir quittée la fait échouer.
      if (b && !atBase) p.away = true;
      else if (atBase && p.away) p.secretFail = true;
      if (atBase) {
        p.hp = Math.min(s.settings.hp, p.hp + BASE.healPerSec);
        if (now - (p.baseAmmoAt || 0) >= BASE.ammoEvery) { p.baseAmmoAt = now; this.ev({ e: 'baseammo', id }); }
      }
    }
    this.supply(now);
    // Objet posé au sol, à aller chercher.
    if (now >= this.nextGround) {
      this.nextGround = now + this.rules.item * 1000;
      const alive = Object.keys(s.players).filter((id) => s.players[id].alive);
      if (alive.length) {
        const c = this.local(alive[Math.floor(Math.random() * alive.length)]);
        const a = Math.random() * Math.PI * 2, r = ITEMS.groundMin + Math.random() * (ITEMS.groundMax - ITEMS.groundMin);
        const q = this.arena ? (randomWalkable(this.arena, Math.random, (p) => Math.hypot(p.x - c.x, p.y - c.y) > 1.5) || c) : { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
        this.spawnItem(q.x, q.y);
      }
    }
    if (s.phase === 'playing' && now >= s.endAt) { s.result = 'win'; s.phase = 'ended'; }
  }
}

// Champs propres au mode zombies, remis à zéro à chaque partie.
function freshCoop() {
  // away / secretFail / secret : mission secrète « survivre jusqu'à la vague 3 sans retourner à sa base ».
  return { xp: 0, zk: 0, mission: 0, mprog: 0, atBase: false, baseAmmoAt: 0, away: false, secretFail: false, secret: false };
}
