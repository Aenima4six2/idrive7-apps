/**
 * Part of Redline's experimental features; apps/redline/README.md has the whole picture.
 *
 * What the HUD drawing files share: the grade colours, the shift grade's timing and the label fitting.
 * Requires nothing, so any drawing file can require it.
 */

export type ToneName = 'low' | 'mid' | 'high' | 'limit' | 'cold' | 'warm' | 'hot';
export type PaletteTone = ToneName | 'text';

export interface ThemePalette {
  low: string;
  mid: string;
  high: string;
  limit: string;
  cold: string;
  warm: string;
  hot: string;
  text: string;
}

export type ShiftVerdict = 'SPOT ON' | 'EARLY' | 'LATE' | 'LIMITER' | 'COLD REV' | 'KNOCK' | 'LAUNCH';

export interface ShiftChip {
  tone?: PaletteTone;
  verdict: ShiftVerdict;
}

export interface TextOptions {
  align?: 'left' | 'center' | 'right';
  font?: string;
  spacing?: number;
}

export interface TextMeasureCanvas {
  textWidth?: (text: string, size: number, options?: TextOptions) => number;
}

/** Each shift grade's palette colour. */
const GRADE: Record<ShiftVerdict, PaletteTone> = {
  'SPOT ON': 'low',
  EARLY: 'mid',
  LATE: 'high',
  LIMITER: 'limit',
  'COLD REV': 'cold',
  KNOCK: 'limit',
  LAUNCH: 'text',
};

/** A chip's colour: its own tone (the launch time), else its grade's. */
function chipCol(chip: ShiftChip, palette: ThemePalette): string {
  return palette[chip.tone || GRADE[chip.verdict]] || palette.text;
}

/** A tone's colour ('cold', 'hot'...): base for none or 'text'. */
function isToneName(tone: string): tone is ToneName {
  return (
    tone === 'low' ||
    tone === 'mid' ||
    tone === 'high' ||
    tone === 'limit' ||
    tone === 'cold' ||
    tone === 'warm' ||
    tone === 'hot'
  );
}

function toneCol(tone: string | null | undefined, palette: ThemePalette, base: string): string {
  return tone && tone !== 'text' && isToneName(tone) ? palette[tone] || base : base;
}

/**
 * The grade's 1.5 s, in ms: the word pops in over pop, a ring grows from it over ring, and it fades
 * from hold to hold + fade.
 */
const BURST = { pop: 150, ring: 500, hold: 1200, fade: 300 } as const;

type BurstAge = number;

/** The word's alpha at age a. */
function burstAlpha(age: BurstAge): number {
  return age > BURST.hold ? Math.max(0, Math.min(1, 1 - (age - BURST.hold) / BURST.fade)) : 1;
}

/** How far the ring has grown at age a (0..1), or -1 once it's gone. */
function burstRing(age: BurstAge): number {
  return age < BURST.ring ? age / BURST.ring : -1;
}

/** size made smaller (down to 8 px) when text would be wider than room. */
function fitSize(cv: TextMeasureCanvas, text: string, size: number, room: number, opts?: TextOptions): number {
  if (!cv.textWidth) return size;

  const w = cv.textWidth(text, size, opts);

  return w > room ? Math.max(8, (size * room) / w) : size;
}

export { GRADE, chipCol, toneCol, BURST, burstAlpha, burstRing, fitSize };
