import type { AppContext, Logger } from '../runtime';
import type { DiagnosticLink, ReadingSource } from './types';

/**
 * Part of Redline's experimental features; apps/redline/README.md has the whole picture
 * (settings, learning, files, logs, rules for this code).
 *
 * Gearbox oil temperature for Redline's HUD, from whichever source answers:
 *   1. the gearbox unit (EGS, 0x18) over UDS 22, read-only: ZF 8HP _GETRIEBEOELTEMPERATUR (6000,
 *      deg C + 40, read on a G22), then DA12 (deg C + 48, unconfirmed); every 5 s while wanted;
 *   2. SOME/IP BasicDataSet.valueTemperatureTransmissionOil (deg C + 48, 255 = none); some cars
 *      never fill it, so a value that has not changed since start counts only after the EGS failed.
 * The same candidates as Car Vitals (apps/car_vitals/app.json config.dme.egs).
 * Never throws; value() is a number in deg C or null.
 */
const { ReadOnlyDiag } = require('./kit/readonly-diag');
const { DidReader } = require('./kit/dids');

const EGS = [
  { ecu: 0x18, did: '6000', bytes: 1, at: 0, factor: 1, offset: -40, min: -40, max: 160 },
  { ecu: 0x18, did: 'DA12', bytes: 1, at: 0, factor: 1, offset: -48, min: -40, max: 160 },
];

const POLL_MS = 5000;
const FAIL_RETRY_MS = 60000;
const STALE_MS = 20000;

class GearboxTemp {
  private ctx: AppContext;
  private log: Logger;
  private egs: number | null;
  private egsT: number;
  private triedT: number;
  private egsFails: number;
  private bds: number | null;
  private bdsFirst: number | null;
  private bdsMoved: boolean;
  link: DiagnosticLink | null;
  private rd: ReadingSource | null;
  private timer: NodeJS.Timer | null;
  private busy: boolean;
  source: string;

  constructor(ctx: AppContext) {
    this.ctx = ctx;
    this.log = ctx.log;
    // egsT: when EGS last gave a temperature (its age); triedT: when it was last asked (the retry pace)
    this.egs = null;
    this.egsT = 0;
    this.triedT = 0;
    this.egsFails = 0;
    this.bds = null;
    this.bdsFirst = null;
    this.bdsMoved = false;
    this.link = null;
    this.rd = null;
    this.timer = null;
    this.busy = false;
    this.source = '';
  }

  /** Signal handlers for Car's extra watches: { 'de.bmw.infrastructure.analytics.BasicDataSet': ... }. */
  handlers() {
    return {
      'de.bmw.infrastructure.analytics.BasicDataSet': {
        basicDataSet: (v: unknown) => {
          try {
            const raw =
              v && typeof v === 'object' ? (v as Record<string, unknown>).valueTemperatureTransmissionOil : null;

            if (typeof raw !== 'number' || raw === 255) return;
            if (this.bdsFirst === null) this.bdsFirst = raw;
            else if (raw !== this.bdsFirst) this.bdsMoved = true;
            this.bds = raw - 48;
          } catch {
            /* never throw from a signal */
          }
        },
      },
    };
  }

  /** The read-only diagnostics link, made on first use; shared with knock.ts (one link to the car). */
  diag(): DiagnosticLink {
    if (!this.link) {
      const link: DiagnosticLink = new ReadOnlyDiag(this.ctx.signals, this.log);

      this.link = link;
      Promise.resolve(link.init()).catch((e: unknown) =>
        this.log.warn('gearbox: diag link: ' + (e instanceof Error ? e.message : e)),
      );
      this.rd = new DidReader(link, { ecu: 0x18 });
    }

    return this.link;
  }

  /** Poll the EGS while wanted (the HUD is on); stop() when not. */
  start() {
    if (this.timer) return;

    try {
      this.diag();
      this.timer = setInterval(() => this._poll(), POLL_MS);
      this._poll();
    } catch (e) {
      this.log.warn('gearbox: ' + (e instanceof Error ? e.message : e));
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  _poll() {
    const rd = this.rd;

    if (this.busy || !rd) return;
    if (this.egsFails >= 3 && Date.now() - this.triedT < FAIL_RETRY_MS) return; // EGS silent: try again each minute
    this.busy = true;
    if (this.egsFails >= 3 && this.link && this.link.wake) this.link.wake(0x18); // retried each minute: may have been asleep
    Promise.resolve()
      .then(() => rd.value('egs', EGS))
      .then((v) => {
        this.triedT = Date.now();

        if (v === null) {
          this.egsFails++;

          if (this.egsFails === 3) {
            const r = rd.raws;
            const why = EGS.map((c) => c.did + ': ' + ((r[rd.key(c)] || {}).why || '?')).join(', ');

            this.log.info('gearbox: EGS gives no temperature (' + why + '), using BasicDataSet when it moves');
          }
        } else {
          if (this.egsFails || this.egs === null)
            this.log.info('gearbox: EGS ' + EGS[rd.pick.egs || 0].did + ' = ' + v + ' C');
          this.egs = v;
          this.egsT = this.triedT;
          this.egsFails = 0;
        }
      })
      .catch((e: unknown) => {
        this.triedT = Date.now();
        this.egsFails++;
        this.log.warn('gearbox: ' + (e instanceof Error ? e.message : e));
      })
      .then(() => {
        this.busy = false;
      });
  }

  value() {
    if (this.egs !== null && Date.now() - this.egsT < STALE_MS) {
      this.source = 'EGS';
      return this.egs;
    }

    if (this.bds !== null && (this.bdsMoved || this.egsFails >= 3)) {
      this.source = 'BasicDataSet';
      return this.bds;
    }

    this.source = '';
    return null;
  }
}

export = GearboxTemp;
