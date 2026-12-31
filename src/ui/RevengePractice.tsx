/**
 * DREAM Engine — Oathcall Revenge Practice Scene (`?revenge=1`)
 * One player against the computer. Single-player practice for the founder ruling in
 * docs/gdd/15-oathcall-revenge.md (section 5, first playable version).
 *
 * The real rules code (OathcallTownshipServer) runs this scene — there is no second copy
 * of the rules. The practice clock is accumulated here and passed into every rules call;
 * the computer clock is never read by the rules.
 *
 * Look matches the scene the app opens with (three.js rigs, bloom, soft light sprites).
 * Bully = Dark Knight rig. Friends = Elf Archer, Mage and a second Knight rig. You = Knight.
 *
 * Accessibility: words are at least 24px, strong contrast, few words, bully/friends/you are
 * told apart by words and shape (never colour alone), and the PC's reduced-motion setting is
 * respected. Knockouts are a flash of light — no blood, ever.
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  buildHeroCharacterRig,
  updateCharacterRigAnimation,
  type BuiltCharacterRig,
} from '../engine/characters/hero-and-boss-builder.ts';
import {
  OathcallTownshipServer,
  type OathcallRevengeState,
} from '../engine/combat/oathcall-system.ts';

// ---------------------------------------------------------------------------
// Practice tuning (NOT rules tuning: the rules live in OathcallTownshipServer).
// The practice retry wait is 10 seconds; the normal setting stays 3 minutes.
// ---------------------------------------------------------------------------
const PRACTICE_TUNING = { retryWaitSec: 10 };

const YOU_ID = 'you';
const FRIEND_IDS = ['friend_lyra', 'friend_maren', 'friend_aldric'] as const;
const FRIEND_META = [
  { id: 'friend_lyra', name: 'Lyra', roleLabel: 'FRIEND', rigClass: 'elf-archer' },
  { id: 'friend_maren', name: 'Maren', roleLabel: 'FRIEND', rigClass: 'mage' },
  { id: 'friend_aldric', name: 'Aldric', roleLabel: 'FRIEND', rigClass: 'knight' },
] as const;

const SOLO_BULLIES = [{ id: 'dread', name: 'Dread' }] as const;
const GANG_BULLIES = [
  { id: 'dread', name: 'Dread' },
  { id: 'maul', name: 'Maul' },
  { id: 'grimm', name: 'Grimm' },
] as const;

const FIELD_ZONE = 'zone_emerald_shoals';
const SAFE_ZONE = 'zone_sanctuary_harbor';
const SAFE_CENTER = new THREE.Vector3(0, 0, -34);
const SAFE_RADIUS = 7;
const ARENA_LIMIT = 55;

// Practice fight numbers (placeholders, per rules section 5: alone is hard but possible,
// with three friends you usually win).
const STATS = {
  you: { maxHp: 210, attack: 26, speed: 6.2, range: 2.6, cooldown: 0.55 },
  bully: { maxHp: 320, attack: 46, speed: 5.4, range: 2.9, cooldown: 1.1 },
  friend: { maxHp: 140, attack: 16, speed: 5.2, range: 2.7, cooldown: 0.8 },
};

type Phase = 'field' | 'card' | 'hunting' | 'won' | 'waiting';
type Mode = 'solo' | 'gang';

interface Fighter {
  id: string;
  name: string;
  roleLabel: 'YOU' | 'BULLY' | 'FRIEND';
  rig: BuiltCharacterRig;
  pos: THREE.Vector3;
  homePos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  attack: number;
  speed: number;
  range: number;
  cooldownSec: number;
  attackTimer: number;
  swingT: number; // 0 = idle, (0,1] = swinging
  shieldUntilSimSec: number;
  downUntilSimSec: number;
  alive: boolean;
  flashT: number;
  tagEl: HTMLDivElement | null;
}

interface KillerRowUi {
  id: string;
  name: string;
  state: OathcallRevengeState | 'none';
  isBullyMark: boolean;
  goEnabled: boolean;
  reason: string | null;
  used: boolean;
}

interface UiSnapshot {
  phase: Phase;
  mode: Mode;
  statusLine: string;
  cardReason: string | null;
  killerRows: KillerRowUi[];
  friends: Array<{ id: string; name: string; selected: boolean }>;
  countdownSec: number;
  banner: string | null;
  bannerNote: string | null;
  yourHpPct: number;
  enemies: Array<{ id: string; name: string; hpPct: number }>;
  huntRemainingSec: number;
  killedByName: string;
  lostNothing: boolean;
  practiceTools: Array<{ id: string; label: string }>;
}

function distXZ(a: THREE.Vector3, b: THREE.Vector3): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.hypot(dx, dz);
}

function makeSoftLightTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,244,214,0.85)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function makeSafeSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0b2a33';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#7ff3ff';
  ctx.lineWidth = 14;
  ctx.strokeRect(16, 16, 480, 224);
  ctx.fillStyle = '#7ff3ff';
  ctx.font = 'bold 88px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SAFE AREA', 256, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// The game: owns three.js, the practice clock and the real rules server.
// ---------------------------------------------------------------------------
class RevengePracticeGame {
  private mount: HTMLElement;
  private onSnapshot: (s: UiSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private raf = 0;
  private disposed = false;
  private lastFrameMs: number | null = null;

  server = new OathcallTownshipServer(PRACTICE_TUNING);
  private simSec = 0;
  private mode: Mode = 'solo';
  private phase: Phase = 'field';
  private selectedFriends = new Set<string>();
  private banner: string | null = null;
  private bannerNote: string | null = null;
  private cardReason: string | null = null;
  private lastAttackerBy = new Map<string, string>();
  private reducedMotion = false;
  private snapshotTimer = 0;

  private you!: Fighter;
  private bullies: Fighter[] = [];
  private friends: Fighter[] = [];
  private flashOverlay: HTMLDivElement;
  private flashAlpha = 0;
  private flashTarget = 0;
  private flashHoldUntilSimSec = 0;
  private keys = new Set<string>();
  private lastHitterOnYou: string = SOLO_BULLIES[0].id;
  private tickerWorker: Worker | null = null;

  constructor(mount: HTMLElement, onSnapshot: (s: UiSnapshot) => void) {
    this.mount = mount;
    this.onSnapshot = onSnapshot;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(mount.clientWidth || 1280, mount.clientHeight || 720);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    mount.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x9fc7e8);
    this.scene.fog = new THREE.Fog(0x9fc7e8, 60, 160);
    this.camera = new THREE.PerspectiveCamera(
      58,
      (mount.clientWidth || 1280) / (mount.clientHeight || 720),
      0.1,
      500
    );

    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(mount.clientWidth || 1280, mount.clientHeight || 720),
      this.reducedMotion ? 0.35 : 0.6,
      0.5,
      0.85
    );
    composer.addPass(bloom);
    this.composer = composer;

    // World: open field, lights, ground, safe area, scattered rocks (all in-house geometry).
    this.scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x40622f, 1.0));
    const sun = new THREE.DirectionalLight(0xfff2d8, 1.4);
    sun.position.set(35, 70, 25);
    this.scene.add(sun);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 220),
      new THREE.MeshStandardMaterial({ color: 0x5d8a43, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    const safeRing = new THREE.Mesh(
      new THREE.TorusGeometry(SAFE_RADIUS, 0.35, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0x7ff3ff, emissive: 0x37c8de, emissiveIntensity: 1.4 })
    );
    safeRing.rotation.x = -Math.PI / 2;
    safeRing.position.copy(SAFE_CENTER).setY(0.25);
    this.scene.add(safeRing);

    const safeFill = new THREE.Mesh(
      new THREE.CircleGeometry(SAFE_RADIUS, 48),
      new THREE.MeshStandardMaterial({ color: 0x2b6f7c, transparent: true, opacity: 0.35 })
    );
    safeFill.rotation.x = -Math.PI / 2;
    safeFill.position.copy(SAFE_CENTER).setY(0.05);
    this.scene.add(safeFill);

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(5, 2.4, 0.3),
      new THREE.MeshStandardMaterial({ map: makeSafeSignTexture() })
    );
    sign.position.copy(SAFE_CENTER).add(new THREE.Vector3(0, 3.4, -SAFE_RADIUS - 1.5));
    this.scene.add(sign);
    const signPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 4.6, 10),
      new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 })
    );
    signPost.position.copy(SAFE_CENTER).add(new THREE.Vector3(0, 2.3, -SAFE_RADIUS - 1.5));
    this.scene.add(signPost);

    for (let i = 0; i < 14; i++) {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.7 + (i % 3) * 0.5, 0),
        new THREE.MeshStandardMaterial({ color: 0x7d7f78, roughness: 1 })
      );
      const ang = (i / 14) * Math.PI * 2;
      rock.position.set(Math.cos(ang) * (30 + (i % 4) * 7), 0.5, Math.sin(ang) * (30 + (i % 4) * 7));
      rock.rotation.set(i, i * 1.3, 0);
      this.scene.add(rock);
    }

    // Knockout flash: a soft light sprite in the world + a gentle DOM overlay.
    const flashSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: makeSoftLightTexture(), transparent: true, opacity: 0, depthWrite: false })
    );
    flashSprite.scale.set(10, 10, 1);
    flashSprite.position.copy(SAFE_CENTER).setY(1.6);
    flashSprite.name = 'knockoutFlash';
    this.scene.add(flashSprite);

    this.flashOverlay = document.createElement('div');
    this.flashOverlay.style.cssText =
      'position:absolute;inset:0;background:#ffffff;opacity:0;pointer-events:none;';
    mount.appendChild(this.flashOverlay);

    this.buildActors();
    this.bindInput();
    this.emitSnapshot();
    this.startLoop();

    // Test/QA hook: ?revengeDebug=1 exposes the live game for browser-driven checks.
    // It reads and drives the same public methods a player's clicks and keys reach.
    if (typeof window !== 'undefined' && window.location.search.includes('revengeDebug=1')) {
      (window as unknown as { __practice?: RevengePracticeGame }).__practice = this;
    }
  }

  /**
   * The loop runs on requestAnimationFrame while the tab is visible, and on a Worker
   * ticker when it is hidden (browsers stop hidden-tab rAF and slow its timers, but not
   * Worker timers). Real play always uses the vsync path; practice keeps running either way.
   */
  private startLoop(): void {
    this.raf = requestAnimationFrame(this.tick);
    // Worker ticks keep the practice running when the tab is hidden or when the browser
    // throttles requestAnimationFrame. The sim is time-based, so a slow ticker is enough;
    // on a real player's screen the 60 Hz rAF path does the smooth rendering.
    this.tickerWorker = new Worker(
      URL.createObjectURL(
        new Blob(['setInterval(() => postMessage(0), 250);'], { type: 'text/javascript' })
      )
    );
    // Worker ticks keep the practice running when the tab is hidden or (as in some
    // embedded panes) when the browser throttles requestAnimationFrame to ~1 Hz.
    this.tickerWorker.onmessage = () => this.tick(performance.now());
  }

  // ------------------------------------------------------------------ actors

  private buildActor(
    id: string,
    name: string,
    roleLabel: Fighter['roleLabel'],
    rigClass: 'knight' | 'elf-archer' | 'mage' | 'dark-knight',
    stats: { maxHp: number; attack: number; speed: number; range: number; cooldown: number },
    pos: THREE.Vector3,
    scale = 1
  ): Fighter {
    const rig = buildHeroCharacterRig(rigClass);
    rig.root.scale.setScalar(scale);
    rig.root.position.copy(pos);
    this.scene.add(rig.root);

    const tag = document.createElement('div');
    tag.textContent =
      roleLabel === 'YOU' ? `YOU — ${name.toUpperCase()}` : `${roleLabel} — ${name.toUpperCase()}`;
    const isBully = roleLabel === 'BULLY';
    tag.style.cssText = [
      'position:absolute',
      'transform:translate(-50%,-100%)',
      'padding:4px 12px',
      'border-radius:8px',
      'font:700 24px/1.2 sans-serif',
      'white-space:nowrap',
      isBully ? 'background:#16121c;color:#ffd7d7;border:3px solid #ff5d5d' : '',
      roleLabel === 'YOU' ? 'background:#101828;color:#b9f3ff;border:3px solid #38d5f5' : '',
      roleLabel === 'FRIEND' ? 'background:#0f2013;color:#d6ffd9;border:3px solid #46d97a' : '',
    ]
      .filter(Boolean)
      .join(';');
    this.mount.appendChild(tag);

    return {
      id,
      name,
      roleLabel,
      rig,
      pos: pos.clone(),
      homePos: pos.clone(),
      yaw: 0,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      attack: stats.attack,
      speed: stats.speed,
      range: stats.range,
      cooldownSec: stats.cooldown,
      attackTimer: 0,
      swingT: 0,
      shieldUntilSimSec: 0,
      downUntilSimSec: 0,
      alive: true,
      flashT: 0,
      tagEl: tag,
    };
  }

  private buildActors(): void {
    this.you = this.buildActor(
      YOU_ID,
      'Rowan',
      'YOU',
      'knight',
      STATS.you,
      new THREE.Vector3(0, 0, 8)
    );

    const bullyIds = this.mode === 'solo' ? SOLO_BULLIES : GANG_BULLIES;
    // Gang bullies spawn in a ring at the same distance from you, so all three reach
    // you together and each takes real part in the kill (Everyone Answers).
    const bullySpawns =
      this.mode === 'solo'
        ? [new THREE.Vector3(-16, 0, 16)]
        : [
            new THREE.Vector3(-16, 0, 8),
            new THREE.Vector3(-9, 0, 21.3),
            new THREE.Vector3(-9, 0, -5.3),
          ];
    this.bullies = bullyIds.map((b, i) =>
      this.buildActor(
        b.id,
        b.name,
        'BULLY',
        'dark-knight',
        STATS.bully,
        bullySpawns[i],
        1.35
      )
    );

    this.friends = FRIEND_META.map((f, i) =>
      this.buildActor(
        f.id,
        f.name,
        'FRIEND',
        f.rigClass,
        STATS.friend,
        new THREE.Vector3(3.5 + i * 2, 0, -40 + i * 1.5),
        0.95
      )
    );
    for (const f of this.friends) f.alive = false; // friends wait at the safe area until called

    // The engine sees exactly what the scene sees.
    this.server.registerPlayer({
      id: YOU_ID,
      name: 'Rowan',
      level: 20,
      gearScore: 95,
      position: { x: this.you.pos.x, y: 0, z: this.you.pos.z },
      zoneId: FIELD_ZONE,
      social: { partyIds: [...FRIEND_IDS], guildId: null, guildMemberIds: [], friendIds: [...FRIEND_IDS] },
    });
    for (const b of this.bullies) {
      this.server.registerPlayer({
        id: b.id,
        name: b.name,
        level: 90,
        gearScore: 500,
        position: { x: b.pos.x, y: 0, z: b.pos.z },
        zoneId: FIELD_ZONE,
      });
    }
    for (const f of FRIEND_META) {
      this.server.registerPlayer({
        id: f.id,
        name: f.name,
        level: 21,
        gearScore: 110,
        position: { x: 4, y: 0, z: -34 },
        zoneId: SAFE_ZONE,
      });
      // Practice friends always say yes (rules section 5).
      this.server.grantOathcallConsent(f.id, YOU_ID);
    }
  }

  // ------------------------------------------------------------------- input

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (k === ' ' && this.phase === 'hunting') {
      e.preventDefault();
      this.tryDodge();
    }
    if (k === 'e' && this.phase === 'hunting') this.playerAttack();
  };

  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());

  private onClick = () => {
    if (this.phase === 'hunting') this.playerAttack();
  };

  private bindInput(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onClick);
  }

  private onResize = () => {
    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private tryDodge(): void {
    // The dodge is a short dash; reduced motion keeps it small and slow.
    const dir = this.moveDir();
    if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
    const step = this.reducedMotion ? 1.6 : 2.6;
    this.you.pos.addScaledVector(dir, step);
    this.clampToArena(this.you.pos);
    this.you.shieldUntilSimSec = Math.max(this.you.shieldUntilSimSec, this.simSec + 0.35);
  }

  private playerAttack(): void {
    if (!this.you.alive) return;
    const target = this.hostileFor(this.you);
    if (target && distXZ(this.you.pos, target.pos) <= this.you.range + 0.4) {
      this.faceTowards(this.you, target.pos);
    }
    this.doAttack(this.you, target);
  }

  // ------------------------------------------------------------------- rules

  /** Pressing Go: every check lives in the rules code, never here. */
  pressGo(killerId: string): void {
    if (this.phase !== 'card' && this.phase !== 'won') return;
    const res = this.server.startOathcallHunt(YOU_ID, killerId, [...this.selectedFriends], this.simSec);
    if (!res.ok) {
      this.cardReason = res.reason;
      this.emitSnapshot();
      return;
    }
    this.cardReason = null;
    this.banner = res.hunt.warningBanner;
    this.bannerNote =
      res.hunt.valorBuffPct > 0 ? `Your group hits +${res.hunt.valorBuffPct}% harder this hunt.` : null;

    // Land where the rules say the group landed (read back from the server record).
    const groupIds = res.hunt.groupIds;
    const byId = new Map<string, Fighter>();
    for (const f of [this.you, ...this.friends]) byId.set(f.id, f);
    for (let i = 0; i < groupIds.length; i++) {
      const rec = this.server.getPlayer(groupIds[i])!;
      const fighter = byId.get(groupIds[i]);
      if (!fighter) continue;
      fighter.pos.set(rec.position.x, 0, rec.position.z);
      fighter.alive = true;
      fighter.hp = fighter.maxHp;
      fighter.downUntilSimSec = 0;
      fighter.shieldUntilSimSec = this.simSec + res.hunt.arrivalShieldSec;
      this.faceTowards(fighter, new THREE.Vector3(res.hunt.destination.x, 0, res.hunt.destination.z));
    }

    this.phase = 'hunting';
    this.emitSnapshot();
  }

  toggleFriend(id: string): void {
    if (this.selectedFriends.has(id)) this.selectedFriends.delete(id);
    else if (this.selectedFriends.size < 3) this.selectedFriends.add(id);
    this.emitSnapshot();
  }

  switchMode(mode: Mode): void {
    if (mode === this.mode) return;
    this.resetWorld(mode);
  }

  startOver(): void {
    this.resetWorld(this.mode);
  }

  sendBullyToSafeArea(killerId: string): void {
    const bully = this.bullies.find((b) => b.id === killerId);
    const rec = this.server.getPlayer(killerId);
    if (!bully || !rec) return;
    rec.zoneId = SAFE_ZONE;
    bully.pos.copy(SAFE_CENTER).add(new THREE.Vector3(4, 0, 2));
    if (this.phase === 'hunting' && this.server.getActiveHunt(killerId)) {
      // Mid-hunt the killer reaching a safe area fails the hunt and returns the revenge.
      this.server.failOathcallHunt(killerId, 'killer_reached_safe_area', this.simSec);
      this.endHuntToCard(`The killer reached the safe area. The revenge is kept — try again in ${PRACTICE_TUNING.retryWaitSec} seconds.`);
    }
    this.emitSnapshot();
  }

  bullyLogsOut(killerId: string): void {
    this.server.setPlayerOnline(killerId, false);
    // Mid-hunt a disconnect is no escape: the character stays and can still be beaten.
    this.emitSnapshot();
  }

  private resetWorld(mode: Mode): void {
    // Nothing is deleted: the old rigs and tags are removed from the scene and reused? No —
    // a clean reset: remove rigs and tags, rebuild actors and a fresh server.
    for (const f of [this.you, ...this.bullies, ...this.friends]) {
      this.scene.remove(f.rig.root);
      if (f.tagEl) f.tagEl.remove();
    }
    this.bullies = [];
    this.friends = [];
    this.server = new OathcallTownshipServer(PRACTICE_TUNING);
    this.mode = mode;
    this.phase = 'field';
    this.selectedFriends = new Set();
    this.banner = null;
    this.bannerNote = null;
    this.cardReason = null;
    this.lastAttackerBy.clear();
    this.buildActors();
    this.emitSnapshot();
  }

  private endHuntToCard(reason: string): void {
    this.phase = 'waiting'; // the revenge is kept; the card counts down, then Go comes back
    this.cardReason = reason;
    for (const f of this.friends) {
      f.alive = false;
      f.hp = f.maxHp;
      f.pos.copy(SAFE_CENTER).add(new THREE.Vector3(3.5 + FRIEND_META.findIndex((m) => m.id === f.id) * 2, 0, 2));
    }
    this.you.pos.copy(SAFE_CENTER);
    this.you.alive = true;
    this.you.hp = this.you.maxHp;
    this.server.getPlayer(YOU_ID)!.zoneId = SAFE_ZONE;
    this.emitSnapshot();
  }

  // ------------------------------------------------------------------- loop

  private tick = (ms: number) => {
    if (this.disposed) return;
    const dt =
      this.lastFrameMs == null
        ? 0.016
        : Math.min(Math.max((ms - this.lastFrameMs) / 1000, 0.0005), 0.25);
    this.lastFrameMs = ms;
    this.simSec += dt;

    this.updateFieldAndFight(dt);
    this.updateFlash(dt);
    this.updateRigs(dt);
    this.updateCamera(dt);
    this.updateTags();
    this.composer.render();

    this.snapshotTimer += dt;
    if (this.snapshotTimer >= 0.1) {
      this.snapshotTimer = 0;
      this.emitSnapshot();
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  private moveDir(): THREE.Vector3 {
    const dir = new THREE.Vector3();
    if (this.keys.has('w')) dir.z -= 1;
    if (this.keys.has('s')) dir.z += 1;
    if (this.keys.has('a')) dir.x -= 1;
    if (this.keys.has('d')) dir.x += 1;
    if (dir.lengthSq() > 0) dir.normalize();
    return dir;
  }

  private hostileFor(fighter: Fighter): Fighter | null {
    if (this.phase === 'hunting') {
      const hunt = this.firstActiveHunt();
      if (!hunt) return null;
      if (fighter.id === hunt.killerId) return null; // the killer's target is picked below
      const killer = this.bullies.find((b) => b.id === hunt.killerId) || null;
      if (fighter.roleLabel === 'BULLY') return killer && this.nearestGroupMember(killer) ? killer : null;
      return killer; // you and friends attack the hunted killer
    }
    // Field phase: bullies hunt you.
    if (fighter.roleLabel === 'BULLY') return this.you.alive ? this.you : null;
    return null;
  }

  private firstActiveHunt() {
    for (const b of this.bullies) {
      const hunt = this.server.getActiveHunt(b.id);
      if (hunt) return hunt;
    }
    return undefined;
  }

  private nearestGroupMember(killer: Fighter): Fighter | null {
    const candidates = [this.you, ...this.friends].filter(
      (f) => f.alive && f.downUntilSimSec <= this.simSec
    );
    let best: Fighter | null = null;
    let bestD = Infinity;
    for (const f of candidates) {
      const d = distXZ(f.pos, killer.pos);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  private doAttack(attacker: Fighter, target: Fighter | null): void {
    if (!target || !target.alive || attacker.attackTimer > 0) return;
    if (distXZ(attacker.pos, target.pos) > attacker.range) return;
    attacker.attackTimer = attacker.cooldownSec;
    attacker.swingT = 0.001;
    // The arrival shield ends early if you attack.
    if (attacker.shieldUntilSimSec > this.simSec) attacker.shieldUntilSimSec = 0;
    if (target.shieldUntilSimSec > this.simSec) return; // shielded: no damage
    if (target.downUntilSimSec > this.simSec) return;

    // The +18% bully bonus comes from the rules code (0 after an even fight).
    const buffPct = this.server.getPlayer(attacker.id)?.activeValorBuffPct ?? 0;
    const dmg = attacker.attack * (1 + buffPct / 100);
    target.hp -= dmg;
    target.flashT = 0.2;
    this.lastAttackerBy.set(target.id, attacker.id);

    if (target.id === YOU_ID && this.phase === 'field') {
      // Whole-fight damage ledger for Everyone Answers (a gang kill owes one revenge each).
      this.server.recordPlayerHitOnVictim(attacker.id, YOU_ID, dmg, this.simSec);
      this.lastHitterOnYou = attacker.id;
    }

    if (target.hp <= 0) this.onFighterDown(target);
  }

  private onFighterDown(fighter: Fighter): void {
    fighter.hp = 0;
    fighter.flashT = 1;
    this.flashTarget = 1;
    this.flashHoldUntilSimSec = this.simSec + (this.reducedMotion ? 2.4 : 1.8);

    if (fighter.id === YOU_ID) {
      if (this.phase === 'field') {
        // The bully kill: the rules record it (zero loss, Everyone Answers marks for a gang).
        const ko = this.server.recordPvpKnockout(this.lastHitterOnYou, YOU_ID, this.simSec);
        if (ko.ok && ko.mark.isBullyMark) {
          this.banner = null;
        }
        this.wakeInSafeArea();
        this.phase = 'card';
        this.cardReason = null;
        for (const b of this.bullies) {
          b.hp = b.maxHp;
          b.alive = true;
          b.pos.copy(b.homePos);
        }
        this.emitSnapshot();
        return;
      }
      if (this.phase === 'hunting') {
        // You are down; the friends keep fighting. A wipe is checked when someone goes down.
        fighter.downUntilSimSec = this.simSec + 3;
        this.checkGroupWiped();
      }
      return;
    }

    if (fighter.roleLabel === 'BULLY' && this.phase === 'hunting') {
      const hunt = this.server.getActiveHunt(fighter.id);
      const killedById = this.lastAttackerBy.get(fighter.id) ?? null;
      const res = this.server.resolveOathcallHunt(fighter.id, killedById, this.simSec);
      if (res.ok && res.outcome === 'used') {
        fighter.alive = false;
        if (this.mode === 'gang') {
          // Gang: each bully is crossed off one by one; the others keep their own revenges.
          this.phase = 'card';
          this.cardReason = null;
          this.you.pos.copy(SAFE_CENTER);
          this.server.getPlayer(YOU_ID)!.zoneId = SAFE_ZONE;
          for (const f of this.friends) {
            f.alive = false;
            f.hp = f.maxHp;
            f.pos.copy(SAFE_CENTER).add(new THREE.Vector3(3.5 + FRIEND_META.findIndex((m) => m.id === f.id) * 2, 0, 2));
          }
        } else {
          this.phase = 'won';
          this.banner = null;
        }
        this.emitSnapshot();
        return;
      }
      if (res.ok && res.outcome === 'returned') {
        this.endHuntToCard('Something outside your group stole the kill. The revenge is kept — try again soon.');
      }
      return;
    }

    if (fighter.roleLabel === 'FRIEND' && this.phase === 'hunting') {
      fighter.alive = false;
      this.checkGroupWiped();
    }
  }

  private checkGroupWiped(): void {
    const youDown = this.you.downUntilSimSec > this.simSec;
    const friendsDown = this.friends.every((f) => !f.alive);
    const killerId = this.currentKillerId();
    if (youDown && friendsDown && this.server.getActiveHunt(killerId)) {
      this.server.failOathcallHunt(this.currentKillerId(), 'group_wiped', this.simSec);
      this.you.downUntilSimSec = 0;
      this.endHuntToCard('Everyone in your group was knocked down. The revenge is kept — try again in 10 seconds.');
    }
  }

  private currentKillerId(): string {
    const hunt = this.firstActiveHunt();
    return hunt ? hunt.killerId : this.bullies[0]?.id ?? SOLO_BULLIES[0].id;
  }

  private wakeInSafeArea(): void {
    this.you.pos.copy(SAFE_CENTER);
    this.you.hp = this.you.maxHp;
    this.you.alive = true;
    this.you.downUntilSimSec = 0;
    this.server.getPlayer(YOU_ID)!.zoneId = SAFE_ZONE;
    this.server.getPlayer(YOU_ID)!.position = { x: SAFE_CENTER.x, y: 0, z: SAFE_CENTER.z };
  }

  // ------------------------------------------------------------------ update

  private updateFieldAndFight(dt: number): void {
    // Attack cooldowns and swings tick for everyone.
    for (const f of [this.you, ...this.bullies, ...this.friends]) {
      if (f.attackTimer > 0) f.attackTimer = Math.max(0, f.attackTimer - dt);
      if (f.swingT > 0) {
        f.swingT += dt / 0.35;
        if (f.swingT >= 1) f.swingT = 0;
      }
      if (f.flashT > 0) f.flashT = Math.max(0, f.flashT - dt * 2);
    }

    const canControl = this.phase === 'field' || (this.phase === 'hunting' && this.you.alive && this.you.downUntilSimSec <= this.simSec);

    if (canControl) {
      const dir = this.moveDir();
      if (dir.lengthSq() > 0) {
        this.you.pos.addScaledVector(dir, this.you.speed * dt);
        this.you.yaw = Math.atan2(dir.x, dir.z);
      }
      this.clampToArena(this.you.pos);
    }

    // You getting back up in the safe area after being knocked down mid-hunt.
    if (this.phase === 'hunting' && this.you.downUntilSimSec > 0 && this.simSec >= this.you.downUntilSimSec) {
      this.you.downUntilSimSec = 0;
      this.you.alive = true;
      this.you.hp = this.you.maxHp;
      this.you.pos.copy(SAFE_CENTER);
      this.server.getPlayer(YOU_ID)!.zoneId = SAFE_ZONE;
    }

    if (this.phase === 'field') {
      for (const bully of this.bullies) {
        this.chaseAndAttack(bully, this.you.alive ? this.you : null, dt);
      }
      return;
    }

    if (this.phase === 'hunting') {
      const hunt = this.firstActiveHunt();
      if (hunt) {
        const killer = this.bullies.find((b) => b.id === hunt.killerId)!;
        // The killer reaches the safe area mid-hunt: the hunt fails, the revenge is kept.
        if (this.server.getPlayer(killer.id)!.zoneId === SAFE_ZONE) {
          this.server.failOathcallHunt(killer.id, 'killer_reached_safe_area', this.simSec);
          this.endHuntToCard('The killer reached the safe area. The revenge is kept — try again in 10 seconds.');
          return;
        }
        // Time runs out: the hunt fails, the revenge is kept.
        if (this.simSec >= hunt.endsAtSec) {
          this.server.failOathcallHunt(killer.id, 'time_out', this.simSec);
          this.endHuntToCard('The hunt ran out of time. The revenge is kept — try again in 10 seconds.');
          return;
        }
        const target = this.nearestGroupMember(killer);
        if (target) this.chaseAndAttack(killer, target, dt);
        for (const f of this.friends) {
          if (f.alive && f.downUntilSimSec <= this.simSec) {
            this.chaseAndAttack(f, killer, dt);
          }
        }
        // You attack on click/E only; auto-swing only when in range and facing? Keep click-driven.
      }
    }

    // Waiting state: when the retry wait is over, the Go button comes back (card is re-rendered).
    if (this.phase === 'waiting') {
      const st = this.server.getRevengeState(YOU_ID, this.currentKillerId(), this.simSec);
      if (st === 'ready') {
        this.phase = 'card';
        this.cardReason = null;
        this.emitSnapshot();
      }
    }
  }

  private chaseAndAttack(fighter: Fighter, target: Fighter | null, dt: number): void {
    if (!target || !target.alive) return;
    const d = distXZ(fighter.pos, target.pos);
    if (d > fighter.range) {
      const dir = new THREE.Vector3().subVectors(target.pos, fighter.pos).setY(0).normalize();
      fighter.pos.addScaledVector(dir, fighter.speed * dt);
      this.clampToArena(fighter.pos);
      fighter.yaw = Math.atan2(dir.x, dir.z);
    } else {
      this.faceTowards(fighter, target.pos);
      this.doAttack(fighter, target);
    }
  }

  private faceTowards(fighter: Fighter, at: THREE.Vector3): void {
    fighter.yaw = Math.atan2(at.x - fighter.pos.x, at.z - fighter.pos.z);
  }

  private clampToArena(pos: THREE.Vector3): void {
    pos.x = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, pos.x));
    pos.z = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, pos.z));
  }

  private updateFlash(dt: number): void {
    // The knockout flash holds a moment, then fades gently (longer and slower with reduced motion).
    if (this.flashTarget > 0 && this.simSec < this.flashHoldUntilSimSec) {
      this.flashAlpha = Math.max(this.flashAlpha, 0.95);
    } else {
      const decay = this.reducedMotion ? 0.9 : 2.2;
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * decay);
      if (this.flashTarget > 0 && this.flashAlpha < 0.5) this.flashTarget = 0;
    }
    this.flashOverlay.style.opacity = this.flashAlpha.toFixed(3);
    const flashSprite = this.scene.getObjectByName('knockoutFlash') as THREE.Sprite | undefined;
    if (flashSprite) {
      (flashSprite.material as THREE.SpriteMaterial).opacity = Math.max(0, this.flashAlpha * 0.9);
      flashSprite.position.set(this.you.pos.x, 1.6, this.you.pos.z);
    }
  }

  private updateRigs(dt: number): void {
    for (const f of [this.you, ...this.bullies, ...this.friends]) {
      f.rig.root.position.copy(f.pos);
      f.rig.root.rotation.y = f.yaw;
      const visible = f.alive || f.downUntilSimSec > this.simSec || f.roleLabel !== 'FRIEND';
      f.rig.root.visible = f.roleLabel === 'FRIEND' ? f.alive : visible;
      const swingAngle = f.swingT > 0 ? Math.sin(Math.min(f.swingT, 1) * Math.PI) * 2.1 : 0;
      updateCharacterRigAnimation(f.rig, this.simSec, dt, swingAngle);
      if (f.flashT > 0 && f.rig.materials.emissiveAccent) {
        f.rig.materials.emissiveAccent.emissiveIntensity = 2 + f.flashT * 6;
      }
    }
  }

  private updateCamera(dt: number): void {
    const target = this.you.pos;
    const desired = new THREE.Vector3(target.x, target.y + 9.5, target.z + 13);
    if (this.reducedMotion) {
      this.camera.position.copy(desired); // calm, direct follow — no glide, no shake
    } else {
      this.camera.position.lerp(desired, Math.min(1, dt * 5));
    }
    this.camera.lookAt(target.x, 1.6, target.z - 2);
  }

  private updateTags(): void {
    const w = this.renderer.domElement.clientWidth;
    const h = this.renderer.domElement.clientHeight;
    for (const f of [this.you, ...this.bullies, ...this.friends]) {
      if (!f.tagEl) continue;
      if (!f.rig.root.visible) {
        f.tagEl.style.display = 'none';
        continue;
      }
      f.tagEl.style.display = 'block';
      const v = f.pos.clone().add(new THREE.Vector3(0, 3.1, 0)).project(this.camera);
      f.tagEl.style.left = `${((v.x * 0.5 + 0.5) * w).toFixed(1)}px`;
      f.tagEl.style.top = `${((-v.y * 0.5 + 0.5) * h).toFixed(1)}px`;
      if (f.downUntilSimSec > this.simSec) f.tagEl.textContent = 'DOWN';
      else if (this.phase === 'hunting' && this.server.getPlayer(f.id)?.isOnline === false && f.roleLabel === 'BULLY') {
        f.tagEl.textContent = `${f.roleLabel} — ${f.name.toUpperCase()} (STILL HERE)`;
      } else {
        f.tagEl.textContent =
          f.roleLabel === 'YOU' ? `YOU — ${f.name.toUpperCase()}` : `${f.roleLabel} — ${f.name.toUpperCase()}`;
      }
    }
  }

  // ---------------------------------------------------------------- snapshot

  private emitSnapshot(): void {
    const killers = this.mode === 'solo' ? SOLO_BULLIES : GANG_BULLIES;
    const killerRows: KillerRowUi[] = killers.map((k) => {
      const state = this.server.getRevengeState(YOU_ID, k.id, this.simSec);
      const rec = this.server.getPlayer(k.id)!;
      let goEnabled = false;
      let reason: string | null = null;
      if (state === 'ready') {
        if (rec.zoneId === SAFE_ZONE) {
          reason = 'Dread is inside the safe area. Nothing starts, nothing is used.';
          goEnabled = false;
        } else if (!rec.isOnline) {
          reason = 'Dread is offline. Nothing starts, nothing is used.';
          goEnabled = false;
        } else {
          goEnabled = true;
        }
      } else if (state === 'waiting') {
        reason = 'Waiting to try again.';
        goEnabled = false;
      } else if (state === 'used') {
        reason = null;
        goEnabled = false;
      } else if (state === 'hunting') {
        reason = null;
        goEnabled = false;
      }
      const markRec = this.server.getRevengeRecord(YOU_ID, k.id);
      return {
        id: k.id,
        name: k.name,
        state,
        isBullyMark: markRec?.isBullyMark ?? false,
        goEnabled,
        reason: reason ?? null,
        used: state === 'used',
      };
    });

    const hunt = this.firstActiveHunt();
    const statusLine =
      this.phase === 'field'
        ? this.mode === 'solo'
          ? 'THE BULLY IS COMING FOR YOU'
          : 'THREE BULLIES ARE COMING FOR YOU'
        : this.phase === 'card'
        ? 'YOU WAKE IN THE SAFE AREA'
        : this.phase === 'hunting'
        ? 'THE HUNT IS ON'
        : this.phase === 'won'
        ? 'REVENGE DONE'
        : 'TRY AGAIN';

    const retryNotBefore = this.server.getPlayer(YOU_ID)?.retryNotBeforeSec ?? null;
    const countdownSec =
      this.phase === 'waiting' && retryNotBefore != null
        ? Math.max(0, Math.ceil(retryNotBefore - this.simSec))
        : 0;

    this.onSnapshot({
      phase: this.phase,
      mode: this.mode,
      statusLine,
      cardReason: this.cardReason,
      killerRows,
      friends: FRIEND_META.map((f) => ({ id: f.id, name: f.name, selected: this.selectedFriends.has(f.id) })),
      countdownSec,
      banner: this.banner,
      bannerNote: this.bannerNote,
      yourHpPct: Math.max(0, Math.round((this.you.hp / this.you.maxHp) * 100)),
      enemies: this.bullies
        .filter((b) => b.alive || b.flashT > 0)
        .map((b) => ({ id: b.id, name: b.name, hpPct: Math.max(0, Math.round((b.hp / b.maxHp) * 100)) })),
      huntRemainingSec: hunt ? Math.max(0, Math.ceil(hunt.endsAtSec - this.simSec)) : 0,
      killedByName: this.bullies.find((b) => b.id === this.lastHitterOnYou)?.name ?? 'Dread',
      lostNothing: true,
      practiceTools:
        this.phase === 'card' || this.phase === 'hunting'
          ? [
              { id: 'safe', label: 'Send bully to safe area' },
              { id: 'logout', label: 'Bully logs out' },
            ]
          : [],
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.tickerWorker?.terminate();
    this.tickerWorker = null;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.onClick);
    for (const f of [this.you, ...this.bullies, ...this.friends]) {
      if (f.tagEl) f.tagEl.remove();
      f.rig.root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.geometry?.dispose();
      });
      this.scene.remove(f.rig.root);
    }
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.mount) {
      this.mount.removeChild(this.renderer.domElement);
    }
    if (this.flashOverlay.parentElement === this.mount) {
      this.mount.removeChild(this.flashOverlay);
    }
  }
}

// ---------------------------------------------------------------------------
// React shell: card, HUD, legend. All words 24px+, high contrast, few words.
// ---------------------------------------------------------------------------
export function RevengePractice(): React.ReactElement {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<RevengePracticeGame | null>(null);
  const [ui, setUi] = useState<UiSnapshot | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const game = new RevengePracticeGame(mount, setUi);
    gameRef.current = game;
    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  const cardVisible = ui && (ui.phase === 'card' || ui.phase === 'won' || ui.phase === 'waiting');
  const hunting = ui?.phase === 'hunting';

  return (
    <div
      ref={mountRef}
      style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#9fc7e8' }}
      aria-label="Oathcall revenge practice scene"
    >
      {/* Status banner (top center) */}
      {ui && (
        <div
          style={{
            position: 'absolute',
            top: 18,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(9,12,20,0.88)',
            color: '#ffe9a8',
            font: '700 30px/1.25 sans-serif',
            padding: '12px 26px',
            borderRadius: 12,
            border: '3px solid #ffb02e',
            textAlign: 'center',
            zIndex: 5,
          }}
          role="status"
        >
          {ui.statusLine}
        </div>
      )}

      {/* Killer warning banner from the rules code ("Oathcall answered: N incoming") */}
      {ui?.banner && hunting && (
        <div
          style={{
            position: 'absolute',
            top: 96,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(9,12,20,0.88)',
            color: '#ff9d9d',
            font: '700 26px/1.2 sans-serif',
            padding: '10px 22px',
            borderRadius: 10,
            border: '3px solid #ff5d5d',
            zIndex: 5,
          }}
        >
          {ui.banner}
          {ui.bannerNote ? ` · ${ui.bannerNote}` : ''}
        </div>
      )}

      {/* Your health (bottom right) */}
      {ui && (
        <div
          style={{
            position: 'absolute',
            right: 24,
            bottom: 24,
            background: 'rgba(9,12,20,0.88)',
            color: '#b9f3ff',
            font: '700 24px/1.3 sans-serif',
            padding: '12px 18px',
            borderRadius: 10,
            border: '3px solid #38d5f5',
            zIndex: 5,
            minWidth: 220,
          }}
        >
          YOU — {Math.max(0, ui.yourHpPct)}% STRENGTH
          <div style={{ height: 14, background: '#08131c', marginTop: 8, borderRadius: 7 }}>
            <div
              style={{
                width: `${ui.yourHpPct}%`,
                height: '100%',
                background: '#38d5f5',
                borderRadius: 7,
              }}
            />
          </div>
        </div>
      )}

      {/* Bully health (top left, word + bar: never colour alone) */}
      {ui && ui.enemies.length > 0 && (
        <div
          style={{
            position: 'absolute',
            left: 24,
            top: 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            zIndex: 5,
          }}
        >
          {ui.enemies.map((e) => (
            <div
              key={e.id}
              style={{
                background: 'rgba(9,12,20,0.88)',
                color: '#ffd7d7',
                font: '700 24px/1.3 sans-serif',
                padding: '10px 16px',
                borderRadius: 10,
                border: '3px solid #ff5d5d',
                minWidth: 280,
              }}
            >
              BULLY {e.name.toUpperCase()} — {e.hpPct}%
              <div style={{ height: 14, background: '#1c0810', marginTop: 8, borderRadius: 7 }}>
                <div
                  style={{
                    width: `${e.hpPct}%`,
                    height: '100%',
                    background: '#ff5d5d',
                    borderRadius: 7,
                  }}
                />
              </div>
            </div>
          ))}
          {hunting && (
            <div
              style={{
                background: 'rgba(9,12,20,0.88)',
                color: '#ffe9a8',
                font: '700 24px/1.2 sans-serif',
                padding: '8px 16px',
                borderRadius: 10,
                border: '3px solid #ffb02e',
              }}
            >
              HUNT ENDS IN {ui.huntRemainingSec}s
            </div>
          )}
        </div>
      )}

      {/* Controls legend (bottom left) */}
      {ui && (
        <div
          style={{
            position: 'absolute',
            left: 24,
            bottom: 24,
            background: 'rgba(9,12,20,0.88)',
            color: '#ffffff',
            font: '700 24px/1.4 sans-serif',
            padding: '12px 18px',
            borderRadius: 10,
            border: '3px solid #8b93a5',
            zIndex: 5,
          }}
        >
          MOVE: W A S D
          <br />
          ATTACK: CLICK (OR E)
          <br />
          DODGE: SPACE
        </div>
      )}

      {/* The card: who killed you, friends, Go — the whole rules flow on one panel */}
      {ui && cardVisible && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 96,
            transform: 'translateX(-50%)',
            width: 560,
            maxWidth: 'calc(100vw - 48px)',
            maxHeight: '78vh',
            overflowY: 'auto',
            background: 'rgba(9,12,20,0.94)',
            color: '#ffffff',
            font: '700 26px/1.35 sans-serif',
            padding: '20px 24px',
            borderRadius: 14,
            border: '3px solid #ffb02e',
            zIndex: 6,
          }}
          role="dialog"
          aria-label="Revenge card"
        >
          {ui.killerRows.map((row, idx) => (
            <div key={row.id} style={{ marginBottom: 12 }}>
              {row.used ? (
                <span style={{ color: '#9aa3b2', textDecoration: 'line-through' }}>
                  BULLY {row.name.toUpperCase()} — REVENGE DONE
                </span>
              ) : (
                <span>
                  {ui.mode === 'gang' ? `BULLY ${idx + 1}: ` : 'KILLED BY BULLY '}
                  {row.name.toUpperCase()}
                  {row.isBullyMark ? ' (BULLY KILL)' : ''}
                </span>
              )}
              {row.state === 'ready' && row.goEnabled && (
                <button
                  onClick={() => gameRef.current?.pressGo(row.id)}
                  style={{
                    display: 'block',
                    width: '100%',
                    marginTop: 6,
                    font: '800 30px/1.2 sans-serif',
                    padding: '12px 0',
                    background: '#ffb02e',
                    color: '#16121c',
                    border: '3px solid #ffffff',
                    borderRadius: 10,
                    cursor: 'pointer',
                  }}
                >
                  GO
                </button>
              )}
              {row.state === 'ready' && !row.goEnabled && row.reason && (
                <div style={{ color: '#ff9d9d', marginTop: 4 }}>{row.reason}</div>
              )}
            </div>
          ))}

          {ui.phase === 'waiting' && (
            <div style={{ color: '#ffe9a8' }}>TRY AGAIN IN {ui.countdownSec} SECONDS</div>
          )}
          {ui.cardReason && <div style={{ color: '#ff9d9d' }}>{ui.cardReason}</div>}

          {ui.phase !== 'won' && ui.phase === 'card' && (
            <div style={{ marginTop: 8 }}>
              <div style={{ color: '#b9f3ff' }}>BRING FRIENDS (0 TO 3):</div>
              <div style={{ display: 'flex', gap: 12, marginTop: 6, flexWrap: 'wrap' }}>
                {ui.friends.map((f) => (
                  <label
                    key={f.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      background: f.selected ? '#123f25' : '#101828',
                      color: f.selected ? '#d6ffd9' : '#c8d2e0',
                      border: f.selected ? '3px solid #46d97a' : '3px solid #4a5468',
                      borderRadius: 10,
                      padding: '8px 14px',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={f.selected}
                      onChange={() => gameRef.current?.toggleFriend(f.id)}
                      style={{ width: 26, height: 26, accentColor: '#46d97a' }}
                    />
                    FRIEND {f.name.toUpperCase()}
                  </label>
                ))}
              </div>
            </div>
          )}

          {ui.phase === 'won' && ui.mode === 'solo' && (
            <div style={{ color: '#d6ffd9' }}>REVENGE DONE. THE OATH IS KEPT.</div>
          )}

          {/* Practice tools + setups */}
          <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
            {ui.mode === 'solo' && ui.phase !== 'won' && (
              <button
                onClick={() => gameRef.current?.switchMode('gang')}
                style={practiceButtonStyle()}
              >
                GANG SETUP
              </button>
            )}
            {ui.mode === 'gang' && (
              <button onClick={() => gameRef.current?.switchMode('solo')} style={practiceButtonStyle()}>
                SOLO SETUP
              </button>
            )}
            <button onClick={() => gameRef.current?.startOver()} style={practiceButtonStyle()}>
              START OVER
            </button>
            {ui.practiceTools.map((t) => (
              <button
                key={t.id}
                onClick={() =>
                  t.id === 'safe'
                    ? gameRef.current?.sendBullyToSafeArea(ui.killerRows.find((r) => !r.used)?.id ?? 'dread')
                    : gameRef.current?.bullyLogsOut(ui.killerRows.find((r) => !r.used)?.id ?? 'dread')
                }
                style={practiceButtonStyle()}
              >
                {t.label.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function practiceButtonStyle(): React.CSSProperties {
  return {
    font: '700 24px/1.2 sans-serif',
    padding: '10px 18px',
    background: '#101828',
    color: '#b9f3ff',
    border: '3px solid #38d5f5',
    borderRadius: 10,
    cursor: 'pointer',
  };
}
