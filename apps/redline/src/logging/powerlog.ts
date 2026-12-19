/**
 * Part of Redline's experimental features; apps/redline/README.md has the whole picture.
 *
 * The car's own power and fuel-use displays, logged raw to redline-power.log so their scales can be learned on a
 * drive (none is known yet; nothing in Redline shows them):
 *   Efficiencytainment2 statusPowerRelativHybrid (BMW's hybrid power meter: recovery and electric drive, UInt8
 *   each), statusChargeOfBatteryHybrid, displayPowerDrive / displayPowerDrive2; Efficiencytainment
 *   statusPowerRelativRecuperation; ResetLogic currentConsumption / averageConsumption; KombiIF
 *   statusDisplayElectricalPowerDistribution.
 * Written only while the fuel readout or the recovery / power bar is on (wanted()), for at most MAX_RUN_MS per
 * start of the app, each field at most every GAP_MS (the last value of the gap), and next to it what Redline
 * itself reads at that moment (now(): the hybrid battery's kW, the fuel rate, the speed), so the two can be put
 * side by side. 256 KiB, then renamed to .1 over the older one (two files at most). Never throws.
 */
import * as fs from 'fs';
import * as path from 'path';
type SignalRecord = Record<string, unknown>;
type RedlineValues = { hvKw?: number | null; lph?: number | null; kmh?: number | null };
type PowerOptions = {
  dataDir?: string;
  wanted?: () => boolean;
  now?: () => RedlineValues;
  clock?: () => number;
};
type PowerHandler = (value: SignalRecord) => void;
type PowerHandlers = Record<string, Record<string, PowerHandler>>;

const MAX_BYTES = 256 * 1024;
const GAP_MS = 3000;
const MAX_RUN_MS = 30 * 60 * 1000;
const FIELDS: Record<string, Record<string, string>> = {
  'de.bmw.infotainment.drivingexcitement.Efficiencytainment2': {
    statusPowerRelativHybrid: 'relHybrid',
    statusChargeOfBatteryHybrid: 'chargeHybrid',
    displayPowerDrive: 'powerDrive',
    displayPowerDrive2: 'powerDrive2',
  },
  'de.bmw.infotainment.drivingexcitement.Efficiencytainment': { statusPowerRelativRecuperation: 'relRecup' },
  'de.bmw.infotainment.resetlogic.ResetLogic': { currentConsumption: 'consNow', averageConsumption: 'consAvg' },
  'de.bmw.infotainment.KombiIF': { statusDisplayElectricalPowerDistribution: 'powerDist' },
};

/**
 * opts: { dataDir, wanted: () => bool, now: () => { hvKw, lph, kmh } (Redline's own values, any may be null),
 * clock: () => ms (tests) }. Returns { handlers(), stop() }.
 */
function start(opts?: PowerOptions) {
  opts = opts || {};

  const clock = opts.clock || Date.now;
  const file = opts.dataDir ? path.join(opts.dataDir, 'redline-power.log') : null;
  const last: Record<string, string> = {};
  const pend: Record<string, string | null> = {};
  const at: Record<string, number> = {};
  const timers: Record<string, ReturnType<typeof setTimeout> | null> = {};
  let used = 0;
  let runFrom: number | null = null;
  let stopped = false;

  const wanted = () => {
    try {
      return !!(opts.wanted && opts.wanted());
    } catch {
      return false;
    }
  };

  const ours = () => {
    try {
      const n = opts.now ? opts.now() || {} : {};
      const f = (v: number | null | undefined, d: number) =>
        typeof v === 'number' && isFinite(v) ? v.toFixed(d) : '-';

      return ' | redline kW ' + f(n.hvKw, 1) + ' l/h ' + f(n.lph, 2) + ' km/h ' + f(n.kmh, 0);
    } catch {
      return '';
    }
  };

  const write = (line: string) => {
    if (!file || stopped) return;

    try {
      const t = clock();

      if (runFrom === null) runFrom = t;
      if (t - runFrom > MAX_RUN_MS) return;

      const st = fs.existsSync(file) ? fs.statSync(file) : null;

      if (st && st.size > MAX_BYTES) fs.renameSync(file, file + '.1');
      fs.appendFileSync(file, new Date().toISOString() + ' ' + line + '\n');
      used++;
    } catch {
      /* a full or read-only disk: no log */
    }
  };

  const flush = (k: string) => {
    try {
      timers[k] = null;
      at[k] = clock();

      const s = pend[k];

      pend[k] = null;
      if (s !== null && s !== undefined && wanted()) write(k + ' = ' + s + ours());
    } catch {
      /* never */
    }
  };

  const handler =
    (k: string): PowerHandler =>
    (v) => {
      try {
        if (stopped || !wanted()) return;

        const s = JSON.stringify(v);

        if (s === last[k]) return;
        last[k] = s;
        pend[k] = s;

        const wait = GAP_MS - (clock() - (at[k] || -Infinity));

        if (wait <= 0) flush(k);
        else if (!timers[k]) timers[k] = setTimeout(() => flush(k), wait);
      } catch {
        /* never throw from a signal */
      }
    };

  return {
    handlers() {
      const out: PowerHandlers = {};

      Object.keys(FIELDS).forEach((iface) => {
        out[iface] = {};
        Object.keys(FIELDS[iface]).forEach((f) => {
          out[iface][f] = handler(FIELDS[iface][f]);
        });
      });
      return out;
    },
    stop() {
      stopped = true;
      Object.keys(timers).forEach((k) => {
        if (timers[k]) clearTimeout(timers[k]);
      });
    },
    lines: () => used,
  };
}

export { start, FIELDS, MAX_BYTES, GAP_MS, MAX_RUN_MS };
