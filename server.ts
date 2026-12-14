import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TTS_MODEL,
  getTtsMonitorSnapshot,
  sanitizeAndValidateGeminiApiKey,
  synthesizeSpeech,
} from './src/utils/ttsServer.ts';
import {
  MPI_DEFAULT_TEXT_MODEL,
  generateMpiLesson,
  generateVectorIllustration,
  getFullFreeTierAuditReport,
  getMpiMonitorSnapshot,
} from './src/utils/mpiServer.ts';
import { FREE_TIER_TTS_MODELS } from './src/utils/freeTierGuard.ts';
import {
  buildSessionCookieHeader,
  getTeacherAuthStatusPayload,
  loginTeacherWithPassword,
  setupFirstRunTeacherPassword,
  verifyTeacherRequest,
} from './src/utils/teacherAuth.ts';
import { applyCorsHeaders } from './src/utils/vercelHttp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (req, res, next) => {
    applyCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const requireTeacherAuth: express.RequestHandler = async (req, res, next) => {
    const auth = await verifyTeacherRequest(req);
    if (!auth.authenticated) {
      res.status(401).json({
        error: 'Akses ditolak. Silakan masuk sebagai guru pemilik terlebih dahulu.',
        code: 'UNAUTHORIZED',
      });
      return;
    }
    next();
  };

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/auth', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, private');
    const result = await getTeacherAuthStatusPayload(req);
    res.status(result.status).json(result.payload);
  });

  app.post('/api/auth', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, private');
    const action =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>).action
        : undefined;

    if (action === 'logout') {
      res.setHeader('Set-Cookie', buildSessionCookieHeader('', 0));
      res.status(200).json({ ok: true, authenticated: false });
      return;
    }

    if (action === 'setup') {
      const result = await setupFirstRunTeacherPassword(req.body);
      if (result.cookieHeader) {
        res.setHeader('Set-Cookie', result.cookieHeader);
      }
      res.status(result.status).json(result.payload);
      return;
    }

    if (action === 'login') {
      const result = await loginTeacherWithPassword(req, req.body);
      if (result.cookieHeader) {
        res.setHeader('Set-Cookie', result.cookieHeader);
      }
      res.status(result.status).json(result.payload);
      return;
    }

    res.status(400).json({
      error: 'Action tidak valid. Gunakan login, setup, atau logout.',
    });
  });

  app.get('/api/health', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, private');
    const auth = await verifyTeacherRequest(req);
    if (!auth.authenticated) {
      res.json({
        ok: true,
        protected: true,
        authenticated: false,
        singleUserMode: true,
      });
      return;
    }

    const ttsMonitor = await getTtsMonitorSnapshot();
    const mpiMonitor = await getMpiMonitorSnapshot();
    res.json({
      ok: true,
      protected: true,
      authenticated: true,
      singleUserMode: true,
      model: TTS_MODEL,
      ttsModels: FREE_TIER_TTS_MODELS,
      mpiModel: MPI_DEFAULT_TEXT_MODEL,
      defaultIllustrationEngine: '3d_animated',
      hasApiKey: sanitizeAndValidateGeminiApiKey(process.env.GEMINI_API_KEY).ok,
      monitor: ttsMonitor,
      mpiMonitor,
      freeTierAudit: getFullFreeTierAuditReport(
        ttsMonitor.dailyRequestLimit,
        mpiMonitor.dailyRequestLimit,
      ),
    });
  });

  app.post('/api/tts', requireTeacherAuth, async (req, res) => {
    const result = await synthesizeSpeech(req.body);
    if (result.status === 200 && result.binaryBuffer) {
      const mimeType =
        typeof result.payload.mimeType === 'string'
          ? result.payload.mimeType
          : 'audio/wav';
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
        res.setHeader(
          'X-EduZone-Monitor',
          JSON.stringify(result.payload.monitor),
        );
      }
      if (result.payload.diagnostics) {
        res.setHeader(
          'X-EduZone-Tts-Diag',
          JSON.stringify(result.payload.diagnostics),
        );
      }
      res.status(200).send(result.binaryBuffer);
      return;
    }
    res.status(result.status).json(result.payload);
  });

  app.post('/api/mpi', requireTeacherAuth, async (req, res) => {
    const result = await generateMpiLesson(req.body);
    res.status(result.status).json(result.payload);
  });

  app.post('/api/mpi/generate', requireTeacherAuth, async (req, res) => {
    const result = await generateMpiLesson(req.body);
    res.status(result.status).json(result.payload);
  });

  app.post('/api/illustration', requireTeacherAuth, async (req, res) => {
    const result = await generateVectorIllustration(req.body);
    res.status(result.status).json(result.payload);
  });

  app.post('/api/illustration/vector', requireTeacherAuth, async (req, res) => {
    const result = await generateVectorIllustration(req.body);
    res.status(result.status).json(result.payload);
  });

  const distDir = path.join(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && hasBuiltDist);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`EduZone MPI Prompt server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
