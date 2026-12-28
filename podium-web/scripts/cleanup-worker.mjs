import { pathToFileURL } from "node:url";
import pg from "pg";

const { Pool } = pg;
export const DEFAULT_CLEANUP_INTERVAL_MS = 60_000;

function toTimestampParameter(date) {
  return date.toISOString().replace("T", " ").replace("Z", "");
}

export async function runCleanupOnce(pool, now = null) {
  const cutoff = now ? "$1::timestamp" : "(NOW() AT TIME ZONE 'UTC')";
  const params = now ? [toTimestampParameter(now)] : [];
  const [verificationResult, invitationResult] = await Promise.all([
    pool.query(
      `DELETE FROM verification WHERE expires_at <= ${cutoff}`,
      params,
    ),
    pool.query(
      `DELETE FROM invitation WHERE status = 'pending' AND expires_at <= ${cutoff}`,
      params,
    ),
  ]);
  return {
    deletedVerifications: verificationResult.rowCount ?? 0,
    deletedInvitations: invitationResult.rowCount ?? 0,
  };
}

function parseArgs(argv) {
  let once = false;
  let before = null;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--once") {
      once = true;
    } else if (arg === "--before") {
      const value = argv[index + 1];
      if (!value) {
        throw new Error("--before requires an ISO timestamp");
      }
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) {
        throw new Error(`Invalid --before timestamp: ${value}`);
      }
      before = parsed;
      index += 1;
    }
  }

  return { once, before };
}

function resolveIntervalMs() {
  const raw = process.env.CLEANUP_INTERVAL_MS;
  if (!raw) return DEFAULT_CLEANUP_INTERVAL_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid CLEANUP_INTERVAL_MS value: ${raw}`);
  }
  return parsed;
}

function logResult(result) {
  console.log(
    `[cleanup-worker] removed ${result.deletedVerifications} expired verification rows and ${result.deletedInvitations} expired pending invitations`,
  );
}

async function main() {
  const { once, before } = parseArgs(process.argv.slice(2));
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is required for the cleanup worker.");
    process.exit(1);
  }
  const intervalMs = once ? null : resolveIntervalMs();

  const pool = new Pool({ connectionString });

  if (once) {
    try {
      const result = await runCleanupOnce(pool, before);
      logResult(result);
    } finally {
      await pool.end();
    }
    return;
  }

  let running = false;
  let stopping = false;

  async function tick() {
    if (running || stopping) return;
    running = true;
    try {
      const result = await runCleanupOnce(pool, before);
      logResult(result);
    } catch (error) {
      console.error("[cleanup-worker] cleanup failed", error);
    } finally {
      running = false;
    }
  }

  await tick();
  const timer = setInterval(tick, intervalMs ?? DEFAULT_CLEANUP_INTERVAL_MS);

  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    try {
      await pool.end();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    console.error("[cleanup-worker] failed", error);
    process.exitCode = 1;
  });
}
