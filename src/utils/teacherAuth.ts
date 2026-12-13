import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';

export const TEACHER_SESSION_COOKIE = 'eduzone_teacher_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_LOGIN_ATTEMPTS = 8;

export type TeacherAuthMode =
  | 'env_configured'
  | 'claimed'
  | 'needs_setup'
  | 'vercel_env_required';

interface ClaimedTeacherRecord {
  saltHex: string;
  hashHex: string;
  createdAt: number;
}

interface SessionPayload {
  sub: 'teacher';
  role: 'owner';
  iat: number;
  exp: number;
  fp: string;
}

export interface AuthContextOptions {
  authStorePath?: string;
  now?: () => number;
}

export interface TeacherAuthVerificationResult {
  authenticated: boolean;
  via?: 'bearer' | 'cookie';
  reason?:
    | 'NO_CREDENTIALS_CONFIGURED'
    | 'MISSING_TOKEN'
    | 'INVALID_TOKEN'
    | 'EXPIRED_TOKEN'
    | 'CSRF_CHECK_FAILED';
}

let ephemeralSigningKey: Buffer | null = null;

interface AttemptRecord {
  count: number;
  windowStart: number;
}

const failedLoginAttempts = new Map<string, AttemptRecord>();

export function resetLoginAttemptRateLimits() {
  failedLoginAttempts.clear();
}

function getDefaultAuthStorePath(): string {
  return path.join(process.cwd(), '.data', 'teacher-auth.json');
}

function isRunningOnVercel(): boolean {
  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

function getEnvConfiguredPassword(): string {
  const raw = process.env.TEACHER_ACCESS_PASSWORD;
  return typeof raw === 'string' ? raw.trim() : '';
}

async function readClaimedRecord(
  authStorePath?: string,
): Promise<ClaimedTeacherRecord | null> {
  const targetPath = authStorePath || getDefaultAuthStorePath();
  try {
    const raw = await fs.readFile(targetPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ClaimedTeacherRecord>;
    if (
      parsed &&
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string' &&
      parsed.saltHex.length >= 16 &&
      parsed.hashHex.length >= 64
    ) {
      return {
        saltHex: parsed.saltHex,
        hashHex: parsed.hashHex,
        createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function resolveCredentialState(options?: AuthContextOptions): Promise<{
  mode: TeacherAuthMode;
  envPassword: string;
  claimed: ClaimedTeacherRecord | null;
}> {
  const envPassword = getEnvConfiguredPassword();
  if (envPassword.length > 0) {
    return { mode: 'env_configured', envPassword, claimed: null };
  }

  if (isRunningOnVercel() && !options?.authStorePath) {
    return { mode: 'vercel_env_required', envPassword: '', claimed: null };
  }

  const claimed = await readClaimedRecord(options?.authStorePath);
  if (claimed) {
    return { mode: 'claimed', envPassword: '', claimed };
  }

  return { mode: 'needs_setup', envPassword: '', claimed: null };
}

function getCredentialFingerprint(
  envPassword: string,
  claimed: ClaimedTeacherRecord | null,
): string {
  if (envPassword) {
    return crypto
      .createHash('sha256')
      .update(`env:${envPassword}`)
      .digest('hex')
      .slice(0, 16);
  }
  if (claimed) {
    return crypto
      .createHash('sha256')
      .update(`claimed:${claimed.saltHex}:${claimed.hashHex}`)
      .digest('hex')
      .slice(0, 16);
  }
  return 'none';
}

function getSigningKey(envPassword: string, claimed: ClaimedTeacherRecord | null): Buffer {
  const explicitSecret = process.env.TEACHER_SESSION_SECRET?.trim();
  if (explicitSecret && explicitSecret.length >= 16) {
    return crypto.createHash('sha256').update(explicitSecret).digest();
  }

  // On serverless Vercel instances where only TEACHER_ACCESS_PASSWORD is set,
  // derive a deterministic HMAC key from server-only env secrets (never hardcoded).
  if (envPassword) {
    const salt =
      process.env.VERCEL_PROJECT_ID ||
      process.env.GEMINI_API_KEY ||
      envPassword;
    return crypto.createHmac('sha256', envPassword).update(salt).digest();
  }

  if (claimed) {
    return crypto
      .createHmac('sha256', claimed.hashHex)
      .update(claimed.saltHex)
      .digest();
  }

  if (!ephemeralSigningKey) {
    ephemeralSigningKey = crypto.randomBytes(32);
  }
  return ephemeralSigningKey;
}

function encodeBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64url');
}

function signSessionToken(
  payload: SessionPayload,
  signingKey: Buffer,
): string {
  const encodedPayload = encodeBase64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', signingKey)
    .update(encodedPayload)
    .digest();
  return `${encodedPayload}.${encodeBase64Url(sig)}`;
}

function parseSessionToken(
  token: string,
  signingKey: Buffer,
  expectedFingerprint: string,
  nowMs: number,
): { valid: boolean; reason?: 'INVALID_TOKEN' | 'EXPIRED_TOKEN' } {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) {
    return { valid: false, reason: 'INVALID_TOKEN' };
  }

  const encodedPayload = token.slice(0, dotIdx);
  const encodedSig = token.slice(dotIdx + 1);

  try {
    const expectedSig = crypto
      .createHmac('sha256', signingKey)
      .update(encodedPayload)
      .digest();
    const actualSig = Buffer.from(encodedSig, 'base64url');

    if (
      actualSig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(actualSig, expectedSig)
    ) {
      return { valid: false, reason: 'INVALID_TOKEN' };
    }

    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as Partial<SessionPayload>;

    if (
      decoded.sub !== 'teacher' ||
      decoded.role !== 'owner' ||
      typeof decoded.exp !== 'number' ||
      typeof decoded.fp !== 'string'
    ) {
      return { valid: false, reason: 'INVALID_TOKEN' };
    }

    if (decoded.fp !== expectedFingerprint) {
      return { valid: false, reason: 'INVALID_TOKEN' };
    }

    if (decoded.exp <= nowMs) {
      return { valid: false, reason: 'EXPIRED_TOKEN' };
    }

    return { valid: true };
  } catch {
    return { valid: false, reason: 'INVALID_TOKEN' };
  }
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader || typeof cookieHeader !== 'string') return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const rawVal = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function buildSessionCookieHeader(
  token: string,
  maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000),
): string {
  const safeValue = token ? encodeURIComponent(token) : '';
  return `${TEACHER_SESSION_COOKIE}=${safeValue}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

function getHeaderString(
  req: Pick<IncomingMessage, 'headers'>,
  name: string,
): string {
  const raw = req.headers?.[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0] || '';
  return typeof raw === 'string' ? raw : '';
}

function verifyCookieCsrf(req: Pick<IncomingMessage, 'method' | 'headers'>): boolean {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const xRequestedWith = getHeaderString(req, 'x-requested-with').trim();
  if (xRequestedWith.length > 0) {
    return true;
  }

  const originHeader = getHeaderString(req, 'origin').trim();
  const hostHeader = (
    getHeaderString(req, 'x-forwarded-host') || getHeaderString(req, 'host')
  )
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (originHeader && hostHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      return originHost === hostHeader;
    } catch {
      return false;
    }
  }

  return false;
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function getClientIp(
  req: Pick<IncomingMessage, 'headers'> & { socket?: IncomingMessage['socket'] },
): string {
  const forwarded = getHeaderString(req, 'x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim() || 'unknown';
  }
  return req.socket?.remoteAddress || 'unknown';
}

export async function verifyTeacherRequest(
  req: Pick<IncomingMessage, 'method' | 'headers'>,
  options?: AuthContextOptions,
): Promise<TeacherAuthVerificationResult> {
  const nowMs = options?.now ? options.now() : Date.now();
  const { mode, envPassword, claimed } = await resolveCredentialState(options);

  if (mode === 'needs_setup' || mode === 'vercel_env_required') {
    return { authenticated: false, reason: 'NO_CREDENTIALS_CONFIGURED' };
  }

  const fp = getCredentialFingerprint(envPassword, claimed);
  const signingKey = getSigningKey(envPassword, claimed);

  const authHeader = getHeaderString(req, 'authorization').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    const check = parseSessionToken(bearerToken, signingKey, fp, nowMs);
    if (check.valid) {
      return { authenticated: true, via: 'bearer' };
    }
    return {
      authenticated: false,
      reason: check.reason || 'INVALID_TOKEN',
    };
  }

  const cookies = parseCookies(getHeaderString(req, 'cookie'));
  const cookieToken = cookies[TEACHER_SESSION_COOKIE];
  if (!cookieToken) {
    return { authenticated: false, reason: 'MISSING_TOKEN' };
  }

  if (!verifyCookieCsrf(req)) {
    return { authenticated: false, reason: 'CSRF_CHECK_FAILED' };
  }

  const check = parseSessionToken(cookieToken, signingKey, fp, nowMs);
  if (check.valid) {
    return { authenticated: true, via: 'cookie' };
  }
  return {
    authenticated: false,
    reason: check.reason || 'INVALID_TOKEN',
  };
}

export async function getTeacherAuthStatusPayload(
  req: Pick<IncomingMessage, 'method' | 'headers'>,
  options?: AuthContextOptions,
): Promise<{
  status: number;
  payload: {
    authenticated: boolean;
    mode: TeacherAuthMode;
    singleUserMode: true;
    isVercel: boolean;
    via?: 'bearer' | 'cookie';
    token?: string;
  };
}> {
  const nowMs = options?.now ? options.now() : Date.now();
  const { mode, envPassword, claimed } = await resolveCredentialState(options);
  const verification = await verifyTeacherRequest(req, options);

  let token: string | undefined;
  if (verification.authenticated) {
    const originHeader = getHeaderString(req, 'origin').trim();
    const hostHeader = (
      getHeaderString(req, 'x-forwarded-host') || getHeaderString(req, 'host')
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    let sameOrigin = !originHeader;
    if (originHeader && hostHeader) {
      try {
        sameOrigin = new URL(originHeader).host.toLowerCase() === hostHeader;
      } catch {
        sameOrigin = false;
      }
    }
    if (sameOrigin && hostHeader) {
      const fp = getCredentialFingerprint(envPassword, claimed);
      const signingKey = getSigningKey(envPassword, claimed);
      token = signSessionToken(
        {
          sub: 'teacher',
          role: 'owner',
          iat: nowMs,
          exp: nowMs + SESSION_TTL_MS,
          fp,
        },
        signingKey,
      );
    }
  }

  return {
    status: 200,
    payload: {
      authenticated: verification.authenticated,
      mode,
      singleUserMode: true,
      isVercel: isRunningOnVercel(),
      via: verification.via,
      ...(token ? { token } : {}),
    },
  };
}

export async function setupFirstRunTeacherPassword(
  rawBody: unknown,
  options?: AuthContextOptions,
): Promise<{
  status: number;
  payload: Record<string, unknown>;
  cookieHeader?: string;
}> {
  const nowMs = options?.now ? options.now() : Date.now();
  const { mode } = await resolveCredentialState(options);

  if (mode === 'env_configured') {
    return {
      status: 409,
      payload: {
        error:
          'Kata sandi guru sudah dikonfigurasi melalui Environment Variable server (TEACHER_ACCESS_PASSWORD). Gunakan halaman login.',
      },
    };
  }
  if (mode === 'claimed') {
    return {
      status: 409,
      payload: {
        error:
          'Kata sandi guru pribadi sudah pernah dibuat di server ini. Silakan masuk menggunakan kata sandi Anda.',
      },
    };
  }
  if (mode === 'vercel_env_required') {
    return {
      status: 400,
      payload: {
        error:
          'Pada Vercel deployment, atur Environment Variable TEACHER_ACCESS_PASSWORD di Vercel Dashboard lalu Redeploy.',
      },
    };
  }

  const body =
    rawBody && typeof rawBody === 'object'
      ? (rawBody as Record<string, unknown>)
      : {};
  const password = typeof body.password === 'string' ? body.password : '';

  if (password.length < 6 || password.length > 128) {
    return {
      status: 400,
      payload: {
        error: 'Kata sandi pribadi guru harus minimal 6 hingga 128 karakter.',
      },
    };
  }

  const targetPath = options?.authStorePath || getDefaultAuthStorePath();
  await fs.mkdir(path.dirname(targetPath), { recursive: true });

  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  const record: ClaimedTeacherRecord = {
    saltHex: salt.toString('hex'),
    hashHex: derived.toString('hex'),
    createdAt: nowMs,
  };

  try {
    await fs.writeFile(targetPath, JSON.stringify(record), {
      encoding: 'utf8',
      flag: 'wx',
    });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EEXIST') {
      return {
        status: 409,
        payload: {
          error: 'Kata sandi guru pribadi sudah terdaftar. Silakan login.',
        },
      };
    }
    throw err;
  }

  const fp = getCredentialFingerprint('', record);
  const signingKey = getSigningKey('', record);
  const token = signSessionToken(
    {
      sub: 'teacher',
      role: 'owner',
      iat: nowMs,
      exp: nowMs + SESSION_TTL_MS,
      fp,
    },
    signingKey,
  );

  return {
    status: 200,
    cookieHeader: buildSessionCookieHeader(token),
    payload: {
      ok: true,
      authenticated: true,
      mode: 'claimed',
      token,
    },
  };
}

export async function loginTeacherWithPassword(
  req: Pick<IncomingMessage, 'headers'> & { socket?: IncomingMessage['socket'] },
  rawBody: unknown,
  options?: AuthContextOptions,
): Promise<{
  status: number;
  payload: Record<string, unknown>;
  cookieHeader?: string;
}> {
  const nowMs = options?.now ? options.now() : Date.now();
  const clientIp = getClientIp(req);
  const attempt = failedLoginAttempts.get(clientIp);
  if (
    attempt &&
    nowMs - attempt.windowStart < LOGIN_WINDOW_MS &&
    attempt.count >= MAX_FAILED_LOGIN_ATTEMPTS
  ) {
    const waitMinutes = Math.max(
      1,
      Math.ceil((LOGIN_WINDOW_MS - (nowMs - attempt.windowStart)) / 60_000),
    );
    return {
      status: 429,
      payload: {
        error: `Terlalu banyak percobaan kata sandi salah. Coba lagi dalam ${waitMinutes} menit.`,
      },
    };
  }

  const { mode, envPassword, claimed } = await resolveCredentialState(options);
  if (mode === 'needs_setup') {
    return {
      status: 400,
      payload: {
        error: 'Kata sandi pribadi belum dibuat. Silakan buat kata sandi pertama kali.',
        mode,
      },
    };
  }
  if (mode === 'vercel_env_required') {
    return {
      status: 503,
      payload: {
        error:
          'TEACHER_ACCESS_PASSWORD belum diatur pada Environment Variables Vercel.',
        mode,
      },
    };
  }

  const body =
    rawBody && typeof rawBody === 'object'
      ? (rawBody as Record<string, unknown>)
      : {};
  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) {
    return {
      status: 400,
      payload: { error: 'Masukkan kata sandi akses guru terlebih dahulu.' },
    };
  }

  let matched = false;
  if (mode === 'env_configured') {
    matched = timingSafeCompareStrings(password, envPassword);
  } else if (mode === 'claimed' && claimed) {
    const salt = Buffer.from(claimed.saltHex, 'hex');
    const expectedHash = Buffer.from(claimed.hashHex, 'hex');
    const actualHash = crypto.scryptSync(password, salt, 64);
    matched =
      actualHash.length === expectedHash.length &&
      crypto.timingSafeEqual(actualHash, expectedHash);
  }

  if (!matched) {
    const prev = failedLoginAttempts.get(clientIp);
    if (!prev || nowMs - prev.windowStart >= LOGIN_WINDOW_MS) {
      failedLoginAttempts.set(clientIp, { count: 1, windowStart: nowMs });
    } else {
      prev.count += 1;
    }
    return {
      status: 401,
      payload: { error: 'Kata sandi salah. Akses khusus pemilik aplikasi.' },
    };
  }

  failedLoginAttempts.delete(clientIp);
  const fp = getCredentialFingerprint(envPassword, claimed);
  const signingKey = getSigningKey(envPassword, claimed);
  const token = signSessionToken(
    {
      sub: 'teacher',
      role: 'owner',
      iat: nowMs,
      exp: nowMs + SESSION_TTL_MS,
      fp,
    },
    signingKey,
  );

  return {
    status: 200,
    cookieHeader: buildSessionCookieHeader(token),
    payload: {
      ok: true,
      authenticated: true,
      mode,
      token,
    },
  };
}
