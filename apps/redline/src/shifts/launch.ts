/**
 * Part of Redline's experimental features; apps/redline/README.md has the whole picture.
 *
 * The launch score: every standing start timed 0-100 km/h (and 0-60 mph) by the kit's run timer, the same
 * one Drag Timer uses (kit/run_timer.js: launch detection, crossings interpolated between samples), and
 * compared with your best, kept in data/launch.json. For the HUD: last(now, mph) -> the run just finished
 * (for 3 s) as { secs, delta (seconds against the best before it, null for a first run), best (a new best),
 * label, at }, else null. Never throws.
 */
import * as fs from 'fs';
import * as path from 'path';
import { writeAtomic } from '../logging/files';

const { RunTimer } = require('./kit/run_timer');

import type { Logger } from '../runtime';

interface LaunchTimer {
  feed(time: number, speed: number): void;
  idle(time: number): void;
}

const SPLITS = [
  { key: 'kmh', label: '0-100', from: 0, to: 100 },
  { key: 'mph', label: '0-60', from: 0, to: 60 * 1.609344 },
];

type SplitKey = 'kmh' | 'mph';
type TimerResult = { result: Record<SplitKey, number | undefined> };
type LaunchResult = {
  at: number;
  result: Record<string, number>;
  delta: Record<string, number | null>;
  pb: Record<string, boolean>;
};
type LaunchOptions = { log: Logger; dataDir: string };

const SPLIT_LABELS: Record<string, string> = { kmh: '0-100', mph: '0-60' };
const SHOW_MS = 3000;
const PLAUSIBLE = { kmh: [1.8, 30], mph: [1.7, 28] }; // seconds: faster than any car, or not a launch

class LaunchScore {
  private log: Logger;
  private file: string;
  private best: Record<string, number>;
  private done: LaunchResult | null;
  private timer: LaunchTimer;

  constructor(opts: LaunchOptions) {
    this.log = opts.log;
    this.file = path.join(opts.dataDir, 'launch.json');
    this.best = {}; // key -> seconds
    this.done = null; // { at, result: { key: seconds } , delta: { key: s|null }, pb: { key: bool } }

    try {
      const j = JSON.parse(fs.readFileSync(this.file, 'utf8'));

      (['kmh', 'mph'] as SplitKey[]).forEach((k) => {
        const v = j.best && j.best[k];

        if (this._ok(k, v)) this.best[k] = v;
      });
    } catch {
      /* none yet */
    }

    this.timer = new RunTimer(SPLITS, { onDone: (r: TimerResult) => this._done(r) });
  }

  _ok(k: SplitKey, v: unknown): v is number {
    return typeof v === 'number' && isFinite(v) && v >= PLAUSIBLE[k][0] && v <= PLAUSIBLE[k][1];
  }

  /** A speed sample (ms, km/h); live data only. */
  feed(t: number, kmh: number) {
    try {
      this.timer.feed(t, kmh);
    } catch (e) {
      this.log.warn('launch: ' + e);
    }
  }

  /** Between samples (the standstill that arms it is counted by the clock). */
  idle(now: number) {
    try {
      this.timer.idle(now);
    } catch (e) {
      this.log.warn('launch: ' + e);
    }
  }

  _done(r: TimerResult) {
    const res: Record<string, number> = {};
    const delta: Record<string, number | null> = {};
    const pb: Record<string, boolean> = {};

    (['kmh', 'mph'] as SplitKey[]).forEach((k) => {
      const v = r.result[k];

      if (!this._ok(k, v)) return;
      res[k] = v;
      delta[k] = this.best[k] === undefined ? null : v - this.best[k];
      pb[k] = this.best[k] === undefined || v < this.best[k];
      if (pb[k]) this.best[k] = v;
    });
    if (!Object.keys(res).length) return;
    this.done = { at: Date.now(), result: res, delta: delta, pb: pb };
    this.log.info(
      'launch: ' +
        Object.keys(res)
          .map(
            (k) =>
              SPLIT_LABELS[k] +
              ' ' +
              res[k].toFixed(2) +
              ' s' +
              (delta[k] === null ? ' (first)' : ' (' + (delta[k] < 0 ? '' : '+') + delta[k].toFixed(2) + ')') +
              (pb[k] ? ' best' : ''),
          )
          .join(', '),
    );
    if (Object.keys(pb).some((k) => pb[k])) this._save();
  }

  _save() {
    writeAtomic(this.file, JSON.stringify({ best: this.best, at: Date.now() }), this.log, 'launch save');
  }

  /** The run just finished, for the HUD (see the header), in the unit chosen. */
  last(now: number, mph: boolean) {
    const d = this.done;
    const k = mph ? 'mph' : 'kmh';

    if (!d || now - d.at > SHOW_MS || d.result[k] === undefined) return null;
    return {
      secs: d.result[k],
      delta: d.delta[k],
      best: d.pb[k],
      label: SPLIT_LABELS[k],
      at: d.at,
    };
  }

  bestOf(mph: boolean) {
    const v = this.best[mph ? 'mph' : 'kmh'];

    return v === undefined ? null : v;
  }

  forget() {
    this.best = {};
    this.done = null;

    try {
      fs.unlinkSync(this.file);
    } catch {
      /* gone */
    }

    this.log.info('launch: best times forgotten');
  }
}

export = LaunchScore;
