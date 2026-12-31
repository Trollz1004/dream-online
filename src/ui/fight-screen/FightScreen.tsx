import React, { useEffect, useRef, useState } from 'react';
import { OrbGlass } from './orb-glass.ts';
import './fight-screen.css';

const ART = '/assets/ui';
const CALM_KEY = 'dream-calm-motion';

export interface FightSkill {
  key: string;
  name: string;
  icon: string;
  isUsed: boolean;
  /** The direction or Shift held with it turns this key into a move of its own. */
  isSpecial?: boolean;
  /** How much of its wait is left, from 1 to 0. */
  cooldown?: number;
  /** Not enough stamina for it. */
  isTired?: boolean;
  use: () => void;
}

export interface FightScreenProps {
  isNight: boolean;
  heroHp: number;
  heroMaxHp: number;
  /** From 0 to 100. */
  power: number;
  powerName: string;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  /** How shaken he is, from 0 to 1. Full, he reels. */
  bossStance: number;
  skills: FightSkill[];
  /** Whether the mouse aims. Null for a hero who does not aim. */
  aim: 'free' | 'aiming' | 'refused' | null;
  /** The list of moves, for a hero who fights with key combinations. */
  moves: { name: string; tells: string; keys: string; defends: string | null }[] | null;
  isMovesOpen: boolean;
  onMoves: (isOpen: boolean) => void;
  isLoading: boolean;
  showWarning: boolean;
  outcome: 'won' | 'lost' | null;
  memories: string[];
  /** Entries of the menu in the corner. */
  menu: { label: string; use: () => void }[];
  /** Film shots show the fight without the panels in the corners. */
  isBare: boolean;
}

/** The art is drawn for a window about 1200 by 760. It grows and shrinks with the window from there. */
const readScale = () => Math.max(0.6, Math.min(1.5, window.innerWidth / 1240, window.innerHeight / 740));
/** The bar shrinks on small windows; the words on the orbs stay at 16 px or more on the screen. */
const orbLabelSize = (scale: number) => Math.max(19, 16 / scale);

export const readCalm = (): boolean => {
  try {
    const kept = localStorage.getItem(CALM_KEY);
    if (kept) return kept === 'on';
  } catch {
    // storage can be switched off; the system's own setting decides then
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

/** Both worlds' metal, one fading into the other when the dream turns. */
const Art: React.FC<{ piece: string; isNight: boolean }> = ({ piece, isNight }) => (
  <>
    {(['day', 'night'] as const).map((world) => (
      <img key={world} alt="" draggable={false} src={`${ART}/${piece}-${world}.webp`} className={`fs-art ${(world === 'night') === isNight ? '' : 'is-off'}`} />
    ))}
  </>
);

export const FightScreen: React.FC<FightScreenProps> = (props) => {
  const { isNight, heroHp, heroMaxHp, power, bossHp, bossMaxHp, outcome } = props;
  const [scale, setScale] = useState(readScale);
  const [isCalm, setIsCalm] = useState(readCalm);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [hasGlass, setHasGlass] = useState(false);
  const leftRef = useRef<HTMLCanvasElement>(null);
  const rightRef = useRef<HTMLCanvasElement>(null);
  const glassRef = useRef<OrbGlass | null>(null);
  const vitality = Math.max(0, Math.min(1, heroHp / heroMaxHp));
  const bossLeft = Math.max(0, Math.min(1, bossHp / bossMaxHp));
  const stateRef = useRef({ vitality, resolve: power / 100, isNight });
  stateRef.current = { vitality, resolve: power / 100, isNight };

  useEffect(() => {
    const fit = () => setScale(readScale());
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    const glass = new OrbGlass(leftRef.current!, rightRef.current!, stateRef.current);
    glassRef.current = glass;
    setHasGlass(glass.isReady);
    let frame = 0;
    let last = performance.now();
    const turn = (now: number) => {
      frame = requestAnimationFrame(turn);
      glass.target = stateRef.current;
      glass.step(Math.max(0, now - last) / 1000);
      last = now;
    };
    if (glass.isReady) frame = requestAnimationFrame(turn);
    return () => {
      cancelAnimationFrame(frame);
      glass.dispose();
    };
  }, []);

  useEffect(() => {
    if (!glassRef.current) return;
    glassRef.current.isCalm = isCalm;
    glassRef.current.refresh();
  }, [isCalm]);

  const closeMenu = () => {
    setIsMenuOpen(false);
    // the keys belong to the arena again: Space on a button that still has focus would press it instead of rolling
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };

  useEffect(() => {
    if (!isMenuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMenuOpen]);

  const { moves, isMovesOpen, onMoves } = props;
  useEffect(() => {
    if (!moves) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || (event.target instanceof HTMLElement && event.target.closest('input, textarea, select'))) return;
      if (event.code === 'KeyL') onMoves(!isMovesOpen);
      else if (event.key === 'Escape' && isMovesOpen) onMoves(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moves, isMovesOpen, onMoves]);

  const toggleCalm = () => {
    setIsCalm(!isCalm);
    try {
      localStorage.setItem(CALM_KEY, isCalm ? 'off' : 'on');
    } catch {
      // it still holds until the page closes
    }
  };

  const bossTop = props.isBare || window.innerWidth >= 1240 ? 0 : 58;
  /** The corner panels grow with the window like the bars, but never shrink below their readable size. */
  const cornerScale = Math.max(1, scale);
  const orbs = [
    { ref: leftRef, at: 58, fill: vitality, tint: 'linear-gradient(#ff5a26, #7a0a05)', words: String(heroHp), label: 'Vitality' },
    { ref: rightRef, at: 888, fill: power / 100, tint: isNight ? 'linear-gradient(#ffb347, #7a3208)' : 'linear-gradient(#3d9dbd, #06263a)', words: `${power}%`, label: props.powerName },
  ];

  return (
    <div className={`fs absolute inset-0 z-20 pointer-events-none ${isNight ? 'is-night' : ''} ${isCalm ? 'is-calm' : ''}`}
      // a mouse press never takes focus, so Space keeps rolling after a click; the Tab key still reaches every button
      onMouseDown={(event) => event.preventDefault()}>
      {!props.isBare && (
        <>
          <div className="absolute top-2 left-3 flex flex-col items-start gap-2 origin-top-left" style={{ transform: `scale(${cornerScale})` }}>
            <div className="fs-panel">
              <div className="fs-title text-[17px] leading-5">Sunken Bastion of Ashfall</div>
              <div className="hidden xl:block mt-1 text-[16px] leading-5 font-semibold">{moves ? <>Direction + key = a move<br />L shows all moves</> : <>WASD move · Space roll</>}<br />N turns the world</div>
            </div>
            {/* What Mireth will remember: only where there is room beside the boss */}
            <div className="fs-panel hidden 2xl:block max-w-[340px]">
              <div className="fs-title text-[16px] leading-5">Mireth's witness</div>
              {props.memories.map((memory, i) => (
                <div key={i} className="mt-1 text-[16px] leading-5">{memory}</div>
              ))}
            </div>
          </div>
          <div className="absolute top-2 right-3 z-10 flex flex-col items-end gap-1 pointer-events-auto origin-top-right" style={{ transform: `scale(${cornerScale})` }}>
            <button className="fs-panel fs-title fs-menu-button" aria-expanded={isMenuOpen} onClick={() => (isMenuOpen ? closeMenu() : setIsMenuOpen(true))}>
              Menu
            </button>
            {isMenuOpen && (
              <div className="fs-panel fs-menu w-[300px]">
                <button aria-pressed={isCalm} onClick={toggleCalm}>Calm motion: {isCalm ? 'on' : 'off'}</button>
                {moves && <button onClick={() => { closeMenu(); onMoves(true); }}>All moves (L)</button>}
                {props.menu.map(({ label, use }) => (
                  <button key={label} onClick={() => { closeMenu(); use(); }}>{label}</button>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <div className="fs-boss" style={{ top: bossTop - 14, transform: `scale(${scale * 0.95})` }}>
        <Art piece="boss" isNight={isNight} />
        <div className="fs-title fs-boss-name">{props.bossName}</div>
        <div className="fs-boss-trough">
          <i className="fs-boss-ghost" style={{ transform: `scaleX(${bossLeft})` }} />
          <i className="fs-boss-life" style={{ transform: `scaleX(${bossLeft})` }} />
        </div>
        {props.bossStance > 0 && (
          <div className={`fs-boss-stance ${props.bossStance >= 1 ? 'is-full' : ''}`}><i style={{ transform: `scaleX(${props.bossStance})` }} /></div>
        )}
        <div className="fs-boss-count">{bossHp} / {bossMaxHp}</div>
      </div>

      <div role="status" className="absolute inset-0 text-center">
        {props.isLoading && <div className="fs-title fs-verdict top-[42%] text-4xl md:text-5xl">Loading the heroes…</div>}
        {props.showWarning && !outcome && (
          <div className="fs-warning" style={{ top: bossTop + 108 * scale }}>{moves ? 'Get out of the ring with SPACE, or hold Q to block' : 'Get out of the ring! Run, or SPACE to roll'}</div>
        )}
        {outcome && (
          <div className={`fs-verdict ${outcome === 'won' ? 'bottom-[250px]' : 'top-[24%]' /* never over the one who fell */}`}>
            <div className="fs-title text-5xl md:text-7xl">{outcome === 'won' ? 'Myth@s falls' : 'You fell'}</div>
            <div className="mt-1 text-2xl md:text-3xl font-bold">{outcome === 'won' ? 'You won.' : 'Get up and try again.'}</div>
          </div>
        )}
      </div>

      {props.aim === 'aiming' && !outcome && !props.isBare && <div className="fs-aim" />}
      {props.aim === 'free' && !props.isLoading && !outcome && !isMovesOpen && !props.isBare && (
        <div className="fs-aim-hint" style={{ bottom: 262 * scale }}><b>Click to aim</b> with the mouse. Esc lets it go.</div>
      )}
      {moves && isMovesOpen && (
        <div className="fs-moves" role="dialog" aria-label="All moves">
          <div className="fs-panel">
            <div className="fs-moves-head">
              <span className="fs-title">All moves</span>
              <button className="fs-title" autoFocus onClick={() => onMoves(false)}>Close (L)</button>
            </div>
            <div className="fs-moves-list">
              {moves.map(({ name, tells, keys, defends }) => (
                <div key={name}>
                  <kbd>{keys}</kbd>
                  <div><b className="fs-title">{name}</b>{defends && <em>{defends}</em>}<br />{tells}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="fs-bar" style={{ transform: `scale(${scale})` }}>
        {vitality < 0.35 && vitality > 0 && <div className="fs-low" style={{ left: 33 }} />}
        {orbs.map(({ ref, at, fill, tint, label }) => (
          <div key={at} className="fs-orb" style={{ left: at }}>
            {!hasGlass && <div className="fs-orb-fill" style={{ height: `${fill * 100}%`, background: tint }} />}
            <canvas ref={ref} />
          </div>
        ))}
        <Art piece="bar" isNight={isNight} />
        {orbs.map(({ at, words, label }) => (
          <div key={label} className="fs-orb-words" style={{ left: at }}>
            <b>{words}</b>
            <span style={{ fontSize: orbLabelSize(scale) }}>{label}</span>
          </div>
        ))}
        {props.skills.map(({ key, name, icon, isUsed, isSpecial, cooldown = 0, isTired, use }, i) => (
          <button key={key} data-skill aria-label={name} onClick={use} className={`fs-skill ${isUsed ? 'is-used' : ''} ${isSpecial ? 'is-special' : ''} ${isTired ? 'is-tired' : ''}`}
            style={{ left: 540 + (i - 3) * 86 - 36, backgroundImage: `url(${ART}/skill-${icon}.webp)` }}>
            {cooldown > 0 && <span className="fs-wait" style={{ '--left': `${cooldown * 360}deg` } as React.CSSProperties} />}
            <span className="fs-key">{key}</span>
            <span className="fs-title fs-tip" style={isSpecial && i % 2 ? { bottom: 126 } : undefined}>{name}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
