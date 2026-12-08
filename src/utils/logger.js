/* Minimal levelled logger. Swap for pino/winston later without touching call sites. */
const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

const current =
  LEVELS[process.env.LOG_LEVEL] ?? (process.env.NODE_ENV === "test" ? LEVELS.error : LEVELS.info);

function write(level, args) {
  if (LEVELS[level] > current) return;
  const stamp = new Date().toISOString();
  const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  fn(`[${stamp}] ${level.toUpperCase()}:`, ...args);
}

export const logger = {
  error: (...a) => write("error", a),
  warn: (...a) => write("warn", a),
  info: (...a) => write("info", a),
  debug: (...a) => write("debug", a),
};
