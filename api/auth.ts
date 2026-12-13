import {
  buildSessionCookieHeader,
  getTeacherAuthStatusPayload,
  loginTeacherWithPassword,
  setupFirstRunTeacherPassword,
} from '../src/utils/teacherAuth.ts';
import {
  type VercelRequest,
  type VercelResponse,
  applyCorsHeaders,
  readVercelJsonBody,
  sendVercelJson,
} from '../src/utils/vercelHttp.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applyCorsHeaders(req, res);
  res.setHeader('Cache-Control', 'no-store, private');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method === 'GET') {
    const statusResult = await getTeacherAuthStatusPayload(req);
    sendVercelJson(res, statusResult.status, statusResult.payload);
    return;
  }

  if (req.method !== 'POST') {
    sendVercelJson(res, 405, {
      error: 'Method not allowed. Gunakan GET atau POST /api/auth.',
    });
    return;
  }

  const body = await readVercelJsonBody(req);
  const action =
    body && typeof body === 'object'
      ? (body as Record<string, unknown>).action
      : undefined;

  if (action === 'logout') {
    res.setHeader('Set-Cookie', buildSessionCookieHeader('', 0));
    sendVercelJson(res, 200, { ok: true, authenticated: false });
    return;
  }

  if (action === 'setup') {
    const result = await setupFirstRunTeacherPassword(body);
    if (result.cookieHeader) {
      res.setHeader('Set-Cookie', result.cookieHeader);
    }
    sendVercelJson(res, result.status, result.payload);
    return;
  }

  if (action === 'login') {
    const result = await loginTeacherWithPassword(req, body);
    if (result.cookieHeader) {
      res.setHeader('Set-Cookie', result.cookieHeader);
    }
    sendVercelJson(res, result.status, result.payload);
    return;
  }

  sendVercelJson(res, 400, {
    error: 'Action tidak valid. Gunakan login, setup, atau logout.',
  });
}
