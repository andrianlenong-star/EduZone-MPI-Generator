import { synthesizeSpeech } from '../src/utils/ttsServer.ts';
import { verifyTeacherRequest } from '../src/utils/teacherAuth.ts';
import {
  type VercelRequest,
  type VercelResponse,
  applyCorsHeaders,
  readVercelJsonBody,
  sendVercelJson,
} from '../src/utils/vercelHttp.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applyCorsHeaders(req, res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendVercelJson(res, 405, {
      error: 'Method not allowed. Gunakan POST /api/tts.',
    });
    return;
  }

  const auth = await verifyTeacherRequest(req);
  if (!auth.authenticated) {
    sendVercelJson(res, 401, {
      error: 'Akses ditolak. Silakan masuk sebagai guru pemilik terlebih dahulu.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  const body = await readVercelJsonBody(req);
  const result = await synthesizeSpeech(body);
  if (result.status === 200 && result.binaryBuffer) {
    const mimeType =
      typeof result.payload.mimeType === 'string'
        ? result.payload.mimeType
        : 'audio/wav';
    res.statusCode = 200;
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-EduZone-Cached', String(Boolean(result.payload.cached)));
    res.setHeader(
      'X-EduZone-Deduplicated',
      String(Boolean(result.payload.deduplicated)),
    );
    if (typeof result.payload.model === 'string') {
      res.setHeader('X-EduZone-Model', result.payload.model);
    }
    if (result.payload.monitor) {
      res.setHeader('X-EduZone-Monitor', JSON.stringify(result.payload.monitor));
    }
    if (result.payload.diagnostics) {
      res.setHeader(
        'X-EduZone-Tts-Diag',
        JSON.stringify(result.payload.diagnostics),
      );
    }
    res.end(result.binaryBuffer);
    return;
  }
  sendVercelJson(res, result.status, result.payload);
}
