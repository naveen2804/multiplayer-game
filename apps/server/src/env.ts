import { fileURLToPath } from 'node:url';

/**
 * Loads apps/server/.env (if present) into process.env. Must be the FIRST
 * import in index.ts: ESM evaluates imports before module bodies, so any
 * module reading env vars at import time (db.ts) would otherwise run early.
 * fileURLToPath (not URL.pathname) so paths with spaces resolve correctly.
 */
try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch {
  // No .env file — env vars may come from the shell/host instead.
}
