/**
 * Part of Redline's experimental features; apps/redline/README.md has the whole picture.
 *
 * Keeps redline.log small: the same kind of line (its text with the numbers taken out) is written at most once
 * every REPEAT_MS; the next one after that says how many were held back ("(+12 like it)"). Errors always go
 * through. The file itself is the kit's: 256 KiB, then renamed to redline.log.1 over the older one (two files at
 * most). Debug lines are not written to the file at all.
 */
import type { Logger } from '../runtime';

const REPEAT_MS = 10 * 60 * 1000;
const MAX_KINDS = 400;

type QuietLogger = Logger & { quiet?: boolean };
type QuietState = { t: number; held: number };

const mono = () => {
  const t = process.hrtime();

  return t[0] * 1000 + t[1] / 1e6;
};

const textOf = (a: unknown[]) =>
  a
    .map((x) => {
      if (x instanceof Error && x.stack) return x.stack;
      if (x !== null && typeof x === 'object') return JSON.stringify(x);
      return String(x);
    })
    .join(' ');

/** log: { error, warn, info, debug }; returns the same shape, quieter. now: the clock (for the tests). */
function wrap(log: Logger, now?: () => number): Logger;
function wrap(log: Logger | null | undefined, now?: () => number): Logger | null | undefined;

function wrap(log: QuietLogger | null | undefined, now?: () => number): Logger | null | undefined {
  if (!log || log.quiet) return log;

  const clock = now || mono;
  let kinds: Record<string, QuietState> = {};
  let n = 0;

  const quiet = (lvl: 'warn' | 'info') =>
    function () {
      const a = Array.prototype.slice.call(arguments);

      try {
        const key =
          lvl +
          ' ' +
          textOf(a)
            .replace(/[-+]?\d[\d.:,]*/g, '#')
            .slice(0, 300);
        const t = clock();
        const k = kinds[key];

        if (k && t - k.t < REPEAT_MS) {
          k.held++;
          return;
        }

        if (!k && ++n > MAX_KINDS) {
          kinds = {};
          n = 1;
        }

        const held = k && k.held ? '(+' + k.held + ' like it)' : '';

        kinds[key] = { t: t, held: 0 };
        return log[lvl].apply(log, held ? a.concat([held]) : a);
      } catch {
        try {
          return log[lvl].apply(log, a);
        } catch {
          /* never */
        }
      }
    };

  const wrapped: QuietLogger = {
    error: log.error.bind(log),
    warn: quiet('warn'),
    info: quiet('info'),
    debug: log.debug ? log.debug.bind(log) : () => {},
    quiet: true,
  };

  return wrapped;
}

export { wrap, REPEAT_MS };
