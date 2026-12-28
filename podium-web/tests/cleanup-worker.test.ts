import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { inArray } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { getDb } from "../src/lib/db";
import {
  invitation,
  organization,
  user,
  verification,
} from "../src/lib/db/schema";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workerPath = join(projectRoot, "scripts", "cleanup-worker.mjs");
const WORKER_BEFORE = "1991-01-01T00:00:00.000Z";
const OLD_EXPIRY = new Date("1990-01-01T00:00:00.000Z");
const FUTURE_EXPIRY = new Date("2999-01-01T00:00:00.000Z");

const baseCompose = readFileSync(
  join(projectRoot, "docker-compose.yml"),
  "utf8",
);
const devCompose = readFileSync(
  join(projectRoot, "docker-compose.dev.yml"),
  "utf8",
);
const workerScript = readFileSync(workerPath, "utf8");

function getServiceBlock(yaml: string, serviceName: string): string {
  const lines = yaml.split("\n");
  const start = lines.findIndex((line) => line.trim() === `${serviceName}:`);
  if (start < 0) return "";
  const indent = lines[start].search(/\S/);
  const block: string[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() && line.search(/\S/) <= indent) break;
    block.push(line);
  }
  return block.join("\n");
}

type WorkerRunResult = {
  code: number | null;
  stdout: string;
  stderr: string;
};

function runWorkerOnce(
  options: { before?: string | null; databaseUrl?: string } = {},
): Promise<WorkerRunResult> {
  const before = options.before === undefined ? WORKER_BEFORE : options.before;
  const args = [workerPath, "--once"];
  if (before !== null) args.push("--before", before);

  return new Promise((resolveResult, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: projectRoot,
      env: {
        ...process.env,
        ...(options.databaseUrl ? { DATABASE_URL: options.databaseUrl } : {}),
      },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolveResult({ code, stdout, stderr });
    });
  });
}

function runWorkerForTicks(
  intervalMs: number,
  ticks: number,
): Promise<WorkerRunResult> {
  return new Promise((resolveResult, reject) => {
    const child = spawn(
      process.execPath,
      [workerPath, "--before", WORKER_BEFORE],
      {
        cwd: projectRoot,
        env: { ...process.env, CLEANUP_INTERVAL_MS: String(intervalMs) },
      },
    );
    let stdout = "";
    let stderr = "";
    let stopping = false;
    let finished = false;

    const occurrenceCount = () =>
      (stdout.match(/\[cleanup-worker\] removed/g) ?? []).length;

    const finish = (code: number | null, error?: Error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolveResult({ code, stdout, stderr });
    };

    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      finish(
        null,
        new Error(
          `worker did not emit ${ticks} ticks; stdout=${stdout} stderr=${stderr}`,
        ),
      );
    }, 5000);

    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      stdout += chunk;
      if (!stopping && occurrenceCount() >= ticks) {
        stopping = true;
        child.kill("SIGTERM");
      }
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", (error) => finish(null, error));
    child.on("close", (code) => {
      if (occurrenceCount() >= ticks) {
        finish(code);
      } else {
        finish(
          code,
          new Error(
            `worker exited before ${ticks} ticks; code=${code} stdout=${stdout} stderr=${stderr}`,
          ),
        );
      }
    });
  });
}

describe("cleanup-worker Docker Compose configuration", () => {
  it("defines the dedicated production cleanup-worker service", () => {
    const block = getServiceBlock(baseCompose, "cleanup-worker");
    expect(block).not.toBe("");
    expect(block).toContain("image: orchestra-podium-web:latest");
    expect(block).toContain('command: ["node", "scripts/cleanup-worker.mjs"]');
    expect(block).toContain("postgres:");
    expect(block).toContain("condition: service_healthy");
    expect(block).not.toMatch(/^\s+ports:/m);
  });

  it("runs cleanup-worker in development against the mounted project", () => {
    const block = getServiceBlock(devCompose, "cleanup-worker");
    expect(block).not.toBe("");
    expect(block).toContain("image: node:24-bookworm-slim");
    expect(block).toContain("build: !reset null");
    expect(block).toContain("scripts/cleanup-worker.mjs");
    expect(block).toContain("postgres:");
    expect(block).toContain("podium-web:");
    expect(block).toContain("condition: service_healthy");
    expect(block).not.toMatch(/^\s+ports:/m);
  });

  it("uses a 60-second default interval unless explicitly overridden", () => {
    expect(workerScript).toContain(
      "export const DEFAULT_CLEANUP_INTERVAL_MS = 60_000;",
    );
    expect(workerScript).toContain(
      "setInterval(tick, intervalMs ?? DEFAULT_CLEANUP_INTERVAL_MS)",
    );
    expect(baseCompose).not.toMatch(/CLEANUP_INTERVAL_MS/);
    expect(devCompose).not.toMatch(/CLEANUP_INTERVAL_MS/);
  });
});

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;
const trackedUserIds = new Set<string>();
const trackedOrganizationIds = new Set<string>();
const trackedVerificationIds = new Set<string>();
const trackedSchemas = new Set<string>();

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}@example.com`;
}

async function cleanupTestData() {
  if (!process.env.DATABASE_URL) return;
  const db = getDb();
  if (trackedOrganizationIds.size > 0) {
    await db
      .delete(organization)
      .where(inArray(organization.id, [...trackedOrganizationIds]));
  }
  if (trackedVerificationIds.size > 0) {
    await db
      .delete(verification)
      .where(inArray(verification.id, [...trackedVerificationIds]));
  }
  if (trackedUserIds.size > 0) {
    await db.delete(user).where(inArray(user.id, [...trackedUserIds]));
  }
  for (const schema of trackedSchemas) {
    await db.$client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  }
  trackedOrganizationIds.clear();
  trackedVerificationIds.clear();
  trackedUserIds.clear();
  trackedSchemas.clear();
}

async function seedWorkerFixture() {
  const db = getDb();
  const userId = crypto.randomUUID();
  trackedUserIds.add(userId);
  await db.insert(user).values({
    id: userId,
    name: "Worker Test User",
    email: uniqueEmail("worker"),
    emailVerified: true,
    image: null,
    createdAt: OLD_EXPIRY,
    updatedAt: OLD_EXPIRY,
  });

  const organizationId = crypto.randomUUID();
  trackedOrganizationIds.add(organizationId);
  await db.insert(organization).values({
    id: organizationId,
    name: "Worker Test Org",
    slug: crypto.randomUUID().replace(/-/g, "").slice(0, 16),
    logo: null,
    createdAt: OLD_EXPIRY,
    metadata: null,
  });

  async function insertVerification(expiresAt: Date, identifierPrefix: string) {
    const id = crypto.randomUUID();
    trackedVerificationIds.add(id);
    await db.insert(verification).values({
      id,
      identifier: `${identifierPrefix}:${id}`,
      value: "value",
      expiresAt,
      createdAt: OLD_EXPIRY,
      updatedAt: OLD_EXPIRY,
    });
    return id;
  }

  async function insertInvitation(status: string, expiresAt: Date) {
    const id = crypto.randomUUID();
    await db.insert(invitation).values({
      id,
      organizationId,
      email: uniqueEmail(`worker-${status}`),
      role: "member",
      status,
      tokenHash: `worker-${crypto.randomUUID()}`,
      expiresAt,
      lastSentAt: OLD_EXPIRY,
      createdAt: OLD_EXPIRY,
      inviterId: userId,
    });
    return id;
  }

  const verificationPrefixes = [
    "email-signup",
    "set-password",
    "reset-password",
    "email-send-client-cooldown",
    "auth-state",
  ];
  const expiredVerificationIds: string[] = [];
  for (const prefix of verificationPrefixes) {
    expiredVerificationIds.push(await insertVerification(OLD_EXPIRY, prefix));
  }
  const liveVerificationId = await insertVerification(
    FUTURE_EXPIRY,
    "email-signup",
  );
  const expiredPendingId = await insertInvitation("pending", OLD_EXPIRY);
  const livePendingId = await insertInvitation("pending", FUTURE_EXPIRY);
  const expiredRevokedId = await insertInvitation("revoked", OLD_EXPIRY);
  const expiredAcceptedId = await insertInvitation("accepted", OLD_EXPIRY);
  const expiredRejectedId = await insertInvitation("rejected", OLD_EXPIRY);
  const expiredCanceledId = await insertInvitation("canceled", OLD_EXPIRY);

  return {
    expiredVerificationIds,
    liveVerificationId,
    expiredPendingId,
    livePendingId,
    expiredRevokedId,
    expiredAcceptedId,
    expiredRejectedId,
    expiredCanceledId,
  };
}

describeDb("cleanup-worker execution against PostgreSQL", () => {
  afterEach(async () => {
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
    await getDb().$client.end();
  });

  it("runs once, deletes every expired verification type, preserves terminal invitations, and is idempotent", async () => {
    const fixture = await seedWorkerFixture();
    const result = await runWorkerOnce();

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    const match =
      /removed (\d+) expired verification rows and (\d+) expired pending invitations/.exec(
        result.stdout,
      );
    expect(match).toBeTruthy();
    expect(Number(match![1])).toBe(5);
    expect(Number(match![2])).toBe(1);

    const db = getDb();
    const verificationRows = await db
      .select({ id: verification.id })
      .from(verification)
      .where(
        inArray(verification.id, [
          ...fixture.expiredVerificationIds,
          fixture.liveVerificationId,
        ]),
      );
    expect(verificationRows.map((row) => row.id)).toEqual([
      fixture.liveVerificationId,
    ]);

    const terminalInvitationIds = [
      fixture.expiredRevokedId,
      fixture.expiredAcceptedId,
      fixture.expiredRejectedId,
      fixture.expiredCanceledId,
    ];
    const invitationRows = await db
      .select({ id: invitation.id })
      .from(invitation)
      .where(
        inArray(invitation.id, [
          fixture.expiredPendingId,
          fixture.livePendingId,
          ...terminalInvitationIds,
        ]),
      );
    expect(invitationRows.map((row) => row.id).sort()).toEqual(
      [fixture.livePendingId, ...terminalInvitationIds].sort(),
    );

    const secondRun = await runWorkerOnce();
    expect(secondRun.code).toBe(0);
    expect(secondRun.stderr).toBe("");
    expect(secondRun.stdout).toContain(
      "removed 0 expired verification rows and 0 expired pending invitations",
    );
  });

  it("uses the current clock when --before is not provided", async () => {
    const db = getDb();
    const schema = `cleanup_worker_default_${crypto
      .randomUUID()
      .replace(/-/g, "")
      .slice(0, 12)}`;
    trackedSchemas.add(schema);
    await db.$client.query(`CREATE SCHEMA "${schema}"`);
    await db.$client.query(
      `CREATE TABLE "${schema}".verification (id text primary key, expires_at timestamp not null)`,
    );
    await db.$client.query(
      `CREATE TABLE "${schema}".invitation (id text primary key, status text not null, expires_at timestamp not null)`,
    );

    const isolatedUrl = new URL(process.env.DATABASE_URL as string);
    isolatedUrl.searchParams.set("options", `-c search_path=${schema}`);
    const isolatedPool = new Pool({ connectionString: isolatedUrl.toString() });

    try {
      await isolatedPool.query(
        `INSERT INTO verification (id, expires_at) VALUES ($1, (NOW() AT TIME ZONE 'UTC') - interval '1 minute'), ($2, (NOW() AT TIME ZONE 'UTC') + interval '1 minute')`,
        ["expired-verification", "live-verification"],
      );
      await isolatedPool.query(
        `INSERT INTO invitation (id, status, expires_at) VALUES ($1, $2, (NOW() AT TIME ZONE 'UTC') - interval '1 minute'), ($3, $4, (NOW() AT TIME ZONE 'UTC') + interval '1 minute'), ($5, $6, (NOW() AT TIME ZONE 'UTC') - interval '1 minute')`,
        [
          "expired-pending",
          "pending",
          "live-pending",
          "pending",
          "expired-revoked",
          "revoked",
        ],
      );

      const result = await runWorkerOnce({
        before: null,
        databaseUrl: isolatedUrl.toString(),
      });
      expect(result.code).toBe(0);
      expect(result.stderr).toBe("");
      expect(result.stdout).toContain(
        "removed 1 expired verification rows and 1 expired pending invitations",
      );

      const verificationRows = await isolatedPool.query(
        "SELECT id FROM verification ORDER BY id",
      );
      expect(verificationRows.rows).toEqual([{ id: "live-verification" }]);
      const invitationRows = await isolatedPool.query(
        "SELECT id FROM invitation ORDER BY id",
      );
      expect(invitationRows.rows).toEqual([
        { id: "expired-revoked" },
        { id: "live-pending" },
      ]);
    } finally {
      await isolatedPool.end();
    }
  });

  it("runs repeatedly on the configured interval and shuts down cleanly", async () => {
    const fixture = await seedWorkerFixture();
    const result = await runWorkerForTicks(50, 2);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(
      (result.stdout.match(/\[cleanup-worker\] removed/g) ?? []).length,
    ).toBeGreaterThanOrEqual(2);

    const remainingExpired = await getDb()
      .select({ id: verification.id })
      .from(verification)
      .where(inArray(verification.id, fixture.expiredVerificationIds));
    expect(remainingExpired).toEqual([]);
  });
});
