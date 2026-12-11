import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  getTeacherAuthStatusPayload,
  loginTeacherWithPassword,
  resetLoginAttemptRateLimits,
  setupFirstRunTeacherPassword,
  verifyTeacherRequest,
} from './teacherAuth.ts';

async function withTempAuthStore<T>(
  fn: (authStorePath: string) => Promise<T>,
): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eduzone-auth-test-'));
  const authStorePath = path.join(dir, 'teacher-auth.json');
  const prevPassword = process.env.TEACHER_ACCESS_PASSWORD;
  const prevVercel = process.env.VERCEL;
  const prevVercelEnv = process.env.VERCEL_ENV;
  delete process.env.TEACHER_ACCESS_PASSWORD;
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
  resetLoginAttemptRateLimits();

  try {
    return await fn(authStorePath);
  } finally {
    if (prevPassword === undefined) {
      delete process.env.TEACHER_ACCESS_PASSWORD;
    } else {
      process.env.TEACHER_ACCESS_PASSWORD = prevPassword;
    }
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevVercelEnv;
    resetLoginAttemptRateLimits();
    await fs.rm(dir, { recursive: true, force: true });
  }
}

test('First-run setup hashes teacher password with scrypt, blocks duplicate claims, and issues valid session', async () => {
  await withTempAuthStore(async (authStorePath) => {
    const initial = await getTeacherAuthStatusPayload(
      { method: 'GET', headers: {} },
      { authStorePath },
    );
    assert.equal(initial.payload.authenticated, false);
    assert.equal(initial.payload.mode, 'needs_setup');

    const badSetup = await setupFirstRunTeacherPassword(
      { password: '123' },
      { authStorePath },
    );
    assert.equal(badSetup.status, 400);

    const setupOk = await setupFirstRunTeacherPassword(
      { password: 'guru-mpi-rahasia' },
      { authStorePath },
    );
    assert.equal(setupOk.status, 200);
    assert.equal(setupOk.payload.authenticated, true);
    assert.equal(typeof setupOk.payload.token, 'string');
    assert.ok(setupOk.cookieHeader?.includes('HttpOnly'));
    assert.ok(setupOk.cookieHeader?.includes('SameSite=None'));
    assert.ok(setupOk.cookieHeader?.includes('Partitioned'));

    // Ensure stored password on disk is hashed, never plaintext
    const storedRaw = await fs.readFile(authStorePath, 'utf8');
    assert.equal(storedRaw.includes('guru-mpi-rahasia'), false);

    // Duplicate first-run claim is blocked
    const dupSetup = await setupFirstRunTeacherPassword(
      { password: 'attacker-password' },
      { authStorePath },
    );
    assert.equal(dupSetup.status, 409);

    // Bearer token authenticates protected routes
    const verified = await verifyTeacherRequest(
      {
        method: 'POST',
        headers: { authorization: `Bearer ${String(setupOk.payload.token)}` },
      },
      { authStorePath },
    );
    assert.equal(verified.authenticated, true);
    assert.equal(verified.via, 'bearer');
  });
});

test('TEACHER_ACCESS_PASSWORD overrides local claim, validates credentials, and enforces CSRF + brute-force protection', async () => {
  await withTempAuthStore(async (authStorePath) => {
    await setupFirstRunTeacherPassword(
      { password: 'local-claimed-pass' },
      { authStorePath },
    );

    process.env.TEACHER_ACCESS_PASSWORD = 'vercel-env-secret-pass';

    const statusRes = await getTeacherAuthStatusPayload(
      { method: 'GET', headers: {} },
      { authStorePath },
    );
    assert.equal(statusRes.payload.mode, 'env_configured');

    // Old claimed password no longer works once env var is active
    const oldLogin = await loginTeacherWithPassword(
      { headers: {} },
      { password: 'local-claimed-pass' },
      { authStorePath },
    );
    assert.equal(oldLogin.status, 401);

    // Env password succeeds
    const envLogin = await loginTeacherWithPassword(
      { headers: {} },
      { password: 'vercel-env-secret-pass' },
      { authStorePath },
    );
    assert.equal(envLogin.status, 200);
    const token = String(envLogin.payload.token);

    // Cookie without CSRF header or matching Origin is blocked on POST
    const cookieNoCsrf = await verifyTeacherRequest(
      {
        method: 'POST',
        headers: { cookie: `eduzone_teacher_session=${encodeURIComponent(token)}` },
      },
      { authStorePath },
    );
    assert.equal(cookieNoCsrf.authenticated, false);
    assert.equal(cookieNoCsrf.reason, 'CSRF_CHECK_FAILED');

    // Cookie with matching Origin succeeds on POST
    const cookieWithOrigin = await verifyTeacherRequest(
      {
        method: 'POST',
        headers: {
          cookie: `eduzone_teacher_session=${encodeURIComponent(token)}`,
          host: 'eduzone.vercel.app',
          origin: 'https://eduzone.vercel.app',
        },
      },
      { authStorePath },
    );
    assert.equal(cookieWithOrigin.authenticated, true);
    assert.equal(cookieWithOrigin.via, 'cookie');

    // Tampered token rejected
    const tampered = await verifyTeacherRequest(
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}x` },
      },
      { authStorePath },
    );
    assert.equal(tampered.authenticated, false);
    assert.equal(tampered.reason, 'INVALID_TOKEN');

    // Brute-force lock triggers 429 after 8 failed attempts
    for (let i = 0; i < 8; i++) {
      await loginTeacherWithPassword(
        { headers: { 'x-forwarded-for': '203.0.113.55' } },
        { password: 'wrong' },
        { authStorePath },
      );
    }
    const throttled = await loginTeacherWithPassword(
      { headers: { 'x-forwarded-for': '203.0.113.55' } },
      { password: 'vercel-env-secret-pass' },
      { authStorePath },
    );
    assert.equal(throttled.status, 429);
  });
});
