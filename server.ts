import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_APP_CUSTOMIZATION,
  sanitizeCustomizationConfig,
} from './src/utils/appCustomization.js';
import type {
  AppCustomizationConfig,
  CustomizationRevision,
} from './src/types/customization.ts';

if (!process.env.VERCEL) {
  for (const envFile of ['.env.development.local', '.env.local', '.env']) {
    const envPath = path.resolve(process.cwd(), envFile);
    if (fs.existsSync(envPath)) process.loadEnvFile(envPath);
  }
}

const PORT = Number(process.env.PORT || 3000);
// Vercel Functions have a read-only filesystem except for /tmp.
const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', '.data')
  : path.resolve(process.cwd(), '.data');
const AUTH_FILE = path.join(DATA_DIR, 'owner-auth.json');
const CONFIG_FILE = path.join(DATA_DIR, 'app-config.json');

// Serverless instances don't share memory, so the signing secret must be stable
// across them: derive it from OWNER_PASSCODE when no explicit secret is set.
function resolveSessionSecret(): string {
  const explicit = process.env.OWNER_SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const envPass = process.env.OWNER_PASSCODE?.trim();
  if (envPass) {
    return crypto.createHmac('sha256', 'owner-session-v1').update(envPass).digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

interface StoredOwnerAuth {
  salt: string;
  hash: string;
  claimedAtMs: number;
}

interface StoredAppState {
  config: AppCustomizationConfig;
  revisions: CustomizationRevision[];
}

const failedAttempts = new Map<string, { count: number; resetAtMs: number }>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStoredOwnerAuth(): StoredOwnerAuth | null {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8')) as StoredOwnerAuth;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function getOwnerAuthMode(): 'env' | 'claimed' | 'needs_claim' {
  const envPass = process.env.OWNER_PASSCODE?.trim();
  if (envPass) return 'env';
  if (readStoredOwnerAuth()) return 'claimed';
  return 'needs_claim';
}

function verifyPasscode(candidate: string): boolean {
  const envPass = process.env.OWNER_PASSCODE?.trim();
  if (envPass) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }

  const stored = readStoredOwnerAuth();
  if (!stored) return false;
  const derived = crypto.scryptSync(candidate, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function issueSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'owner',
      exp: Date.now() + TOKEN_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as { role?: string; exp?: number };
    return (
      decoded.role === 'owner' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const rec = failedAttempts.get(ip);
  if (!rec || now > rec.resetAtMs) return true;
  return rec.count < 10;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const rec = failedAttempts.get(ip);
  if (!rec || now > rec.resetAtMs) {
    failedAttempts.set(ip, { count: 1, resetAtMs: now + 5 * 60 * 1000 });
  } else {
    rec.count += 1;
  }
}

function clearFailedAttempts(ip: string): void {
  failedAttempts.delete(ip);
}

function requireOwnerAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يلزم فتح القسم بكود المالك السري أولاً.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: 'انتهت صلاحية جلسة المالك أو أن الرمز غير صالح.' });
    return;
  }
  next();
}

function readAppState(): StoredAppState {
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      return { config: { ...DEFAULT_APP_CUSTOMIZATION }, revisions: [] };
    }
    const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) as Partial<StoredAppState>;
    const config = sanitizeCustomizationConfig(parsed.config, DEFAULT_APP_CUSTOMIZATION);
    const revisions = Array.isArray(parsed.revisions) ? parsed.revisions.slice(0, 25) : [];
    return { config, revisions };
  } catch {
    return { config: { ...DEFAULT_APP_CUSTOMIZATION }, revisions: [] };
  }
}

function writeAppState(state: StoredAppState): void {
  ensureDataDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public read of current active customization config
  app.get('/api/app-config', (_req, res) => {
    const state = readAppState();
    res.json(state);
  });

  // Owner auth status
  app.get('/api/owner/status', (_req, res) => {
    const mode = getOwnerAuthMode();
    res.json({
      configured: mode !== 'needs_claim',
      mode,
    });
  });

  // One-time initial claim when OWNER_PASSCODE is not configured in env
  app.post('/api/owner/claim', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'تم تجاوز عدد المحاولات المسموح به. انتظر قليلاً.' });
      return;
    }

    if (getOwnerAuthMode() !== 'needs_claim') {
      res.status(409).json({ error: 'الكود السري للمالك مُعد بالفعل.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4 || passcode.length > 32) {
      res.status(400).json({ error: 'يجب أن يتراوح الكود السري بين ٤ و ٣٢ حرفاً أو رقماً.' });
      return;
    }

    try {
      ensureDataDir();
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
      const record: StoredOwnerAuth = {
        salt,
        hash,
        claimedAtMs: Date.now(),
      };
      fs.writeFileSync(AUTH_FILE, JSON.stringify(record), {
        encoding: 'utf8',
        flag: 'wx',
      });
      clearFailedAttempts(ip);
      res.json({ token: issueSessionToken(), mode: 'claimed' });
    } catch {
      res.status(409).json({ error: 'تم إعداد الكود السري مسبقاً.' });
    }
  });

  // Verify owner passcode
  app.post('/api/owner/unlock', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'تم تجاوز عدد المحاولات المسموح به. انتظر ٥ دقائق.' });
      return;
    }

    const mode = getOwnerAuthMode();
    if (mode === 'needs_claim') {
      res.status(400).json({ error: 'يرجى تعيين الكود السري للمالك أولاً.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || !verifyPasscode(passcode)) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'الكود السري غير صحيح.' });
      return;
    }

    clearFailedAttempts(ip);
    res.json({ token: issueSessionToken(), mode });
  });

  // AI-powered autonomous app modification by Owner command
  app.post('/api/owner/ai-modify', requireOwnerAuth, async (req, res) => {
    const command = typeof req.body?.command === 'string' ? req.body.command.trim() : '';
    if (!command || command.length > 1000) {
      res.status(400).json({ error: 'يرجى كتابة أمر واضح للتعديل (بحد أقصى ١٠٠٠ حرف).' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch {
      res.status(503).json({
        error: 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مهيأ على الخادم.',
      });
      return;
    }

    const currentState = readAppState();

    try {
      const systemInstruction = `أنت المهندس الذكي المستقل المدمج داخل تطبيق «رفيق الصلاة» لخدمة مالك التطبيق فقط.
مهمتك: تنفيذ أوامر المالك لتطوير التطبيق وتعديله فوراً عبر إرجاع كائن JSON يحتوي على:
1. "summaryAr": ملخص واضح ومختصر بالعربية لما قمت بتطويره أو تعديله بناءً على أمر المالك.
2. "updatedConfig": كائن الإعدادات الكامل بعد تطبيق التعديلات المطلوبة على الإعدادات الحالية، مع الحفاظ على باقي الحقول التي لم يطلب المالك تغييرها.

الحقول المتاحة للتطوير والتعديل داخل updatedConfig:
- appTitle: اسم التطبيق الظاهر في الشريط العلوي (حتى ٤٠ حرفاً).
- heroSubtitle: جملة ترحيبية أو توجيهية قصيرة تظهر في البطاقة الرئيسية (حتى ١٤٠ حرفاً، أو "" لإخفائها).
- accentColor: اللون الأساسي للتطبيق بصيغة Hex مثل "#0F6E52" (أخضر مسجدي) أو "#1E4D8C" (أزرق هادئ) أو "#7C2D12" (نحاسي دافئ).
- notificationDelayMinutes: عدد الدقائق بعد الأذان لإرسال إشعار الصلاة (الافتراضي ٤٥، النطاق ١..١٢٠).
- noResponseTimeoutMinutes: مهلة الانتظار عند فتح الهاتف قبل جدولة إعادة الإرسال (الافتراضي ٥، النطاق ١..٦٠).
- retryDelayMinutes: مدة إعادة الإرسال عند عدم الرد (الافتراضي ٣٠، النطاق ٥..١٢٠).
- weeklyAuditDay: يوم الجرد الأسبوعي (0=الأحد .. 4=الخميس .. 6=السبت، الافتراضي 4).
- weeklyAuditHour: ساعة الجرد الأسبوعي بنظام ٢٤ ساعة (0..23، الافتراضي 21 أي ٩ مساءً).
- fajrQuestionOverride: نص مخصص لسؤال إشعار الفجر (أو "" للعودة للنص الافتراضي "صليت الفجر؟").
- motivationalBanner: رسالة إيمانية أو تذكير يظهر للمستخدمين في الشاشة الرئيسية (حتى ٢٠٠ حرف).
- customTrackers: مصفوفة (بحد أقصى ٨ عناصر) لإضافة أقسام متابعة يومية تفاعلية جديدة في الشاشة الرئيسية مثل السنن الرواتب أو أذكار الصباح والمساء أو ورد القرآن أو صلاة الضحى. كل عنصر يحتوي على { id, title, description, targetCount }.
- hideFamilyPulse: true لإخفاء بطاقة نبض الأسرة السريع من الرئيسية، أو false لإظهارها.`;

      const requestBody = {
        system_instruction: systemInstruction,
        input: `الإعدادات الحالية للتطبيق:\n${JSON.stringify(currentState.config, null, 2)}\n\nأمر المالك للتطوير والتعديل:\n${command}`,
        store: false,
        response_format: {
          type: 'text' as const,
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summaryAr: {
                type: 'string',
                description: 'ملخص التعديلات التي تم تنفيذها بالعربية.',
              },
              updatedConfig: {
                type: 'object',
                properties: {
                  appTitle: { type: 'string' },
                  heroSubtitle: { type: 'string' },
                  accentColor: { type: 'string' },
                  notificationDelayMinutes: { type: 'integer' },
                  noResponseTimeoutMinutes: { type: 'integer' },
                  retryDelayMinutes: { type: 'integer' },
                  weeklyAuditDay: { type: 'integer' },
                  weeklyAuditHour: { type: 'integer' },
                  fajrQuestionOverride: { type: 'string' },
                  motivationalBanner: { type: 'string' },
                  hideFamilyPulse: { type: 'boolean' },
                  customTrackers: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        title: { type: 'string' },
                        description: { type: 'string' },
                        targetCount: { type: 'integer' },
                      },
                      required: ['id', 'title', 'description', 'targetCount'],
                    },
                  },
                },
                required: [
                  'appTitle',
                  'heroSubtitle',
                  'accentColor',
                  'notificationDelayMinutes',
                  'noResponseTimeoutMinutes',
                  'retryDelayMinutes',
                  'weeklyAuditDay',
                  'weeklyAuditHour',
                  'fajrQuestionOverride',
                  'motivationalBanner',
                  'hideFamilyPulse',
                  'customTrackers',
                ],
              },
            },
            required: ['summaryAr', 'updatedConfig'],
          },
        },
      };

      const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
      let lastModelError: unknown = null;

      for (let i = 0; i < modelsToTry.length; i += 1) {
        const model = modelsToTry[i];
        try {
          interaction = await ai.interactions.create(
            { ...requestBody, model },
            i === 0
              ? ({ retries: { strategy: 'none' }, timeoutMs: 12000 } as never)
              : ({ timeoutMs: 20000 } as never),
          );
          break;
        } catch (modelErr) {
          lastModelError = modelErr;
          const errStr =
            modelErr instanceof Error ? modelErr.message : String(modelErr);
          const isTransient =
            errStr.includes('503') ||
            errStr.includes('service_unavailable') ||
            errStr.includes('high demand') ||
            errStr.includes('429') ||
            errStr.includes('RESOURCE_EXHAUSTED') ||
            errStr.includes('timeout');
          if (!isTransient || i === modelsToTry.length - 1) {
            throw modelErr;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      }

      if (!interaction) {
        throw lastModelError ?? new Error('NO_INTERACTION_RESPONSE');
      }

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'لم يُرجع الذكاء الاصطناعي استجابة صالحة.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        summaryAr?: string;
        updatedConfig?: unknown;
      };

      const nextConfig = sanitizeCustomizationConfig(
        parsed.updatedConfig,
        currentState.config,
      );
      const summaryAr =
        typeof parsed.summaryAr === 'string' && parsed.summaryAr.trim()
          ? parsed.summaryAr.trim().slice(0, 400)
          : 'تم تنفيذ التعديلات المطلوبة على التطبيق بنجاح.';

      const revision: CustomizationRevision = {
        id: crypto.randomUUID(),
        command,
        summaryAr,
        timestampMs: Date.now(),
        config: nextConfig,
      };

      const nextState: StoredAppState = {
        config: nextConfig,
        revisions: [revision, ...currentState.revisions].slice(0, 25),
      };
      writeAppState(nextState);

      res.json({
        summaryAr,
        config: nextState.config,
        revisions: nextState.revisions,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error('Owner AI Modify Error:', msg);
      if (msg.includes('503') || msg.includes('service_unavailable') || msg.includes('high demand')) {
        res.status(503).json({
          error: 'نموذج الذكاء الاصطناعي يشهد ضغطاً مؤقتاً حالياً (503). حاول مجدداً بعد لحظات.',
        });
        return;
      }
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'تم استهلاك الحد المسموح لطلبات الذكاء الاصطناعي مؤقتاً. حاول بعد قليل.',
        });
        return;
      }
      if (msg.includes('403') || msg.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'يرجى التحقق من مفتاح GEMINI_API_KEY في إعدادات الأسرار.',
        });
        return;
      }
      res.status(500).json({
        error: 'تعذر تنفيذ التعديل عبر الذكاء الاصطناعي حالياً. حاول مرة أخرى.',
      });
    }
  });

  // Rollback to a specific revision
  app.post('/api/owner/rollback', requireOwnerAuth, (req, res) => {
    const revisionId = typeof req.body?.revisionId === 'string' ? req.body.revisionId : '';
    const state = readAppState();
    const target = state.revisions.find((r) => r.id === revisionId);
    if (!target) {
      res.status(404).json({ error: 'لم يتم العثور على هذه النسخة.' });
      return;
    }

    const nextConfig = sanitizeCustomizationConfig(target.config, DEFAULT_APP_CUSTOMIZATION);
    const rollbackRev: CustomizationRevision = {
      id: crypto.randomUUID(),
      command: `استرجاع نسخة: ${target.command.slice(0, 40)}`,
      summaryAr: 'تم استرجاع هذه النسخة السابقة من إعدادات التطبيق.',
      timestampMs: Date.now(),
      config: nextConfig,
    };

    const nextState: StoredAppState = {
      config: nextConfig,
      revisions: [rollbackRev, ...state.revisions].slice(0, 25),
    };
    writeAppState(nextState);
    res.json(nextState);
  });

  // Reset all owner customizations to default
  app.post('/api/owner/reset', requireOwnerAuth, (_req, res) => {
    const state = readAppState();
    const resetRev: CustomizationRevision = {
      id: crypto.randomUUID(),
      command: 'استعادة الإعدادات الافتراضية',
      summaryAr: 'تمت إعادة جميع إعدادات التطبيق وإضافاته إلى الحالة الافتراضية.',
      timestampMs: Date.now(),
      config: { ...DEFAULT_APP_CUSTOMIZATION },
    };
    const nextState: StoredAppState = {
      config: { ...DEFAULT_APP_CUSTOMIZATION },
      revisions: [resetRev, ...state.revisions].slice(0, 25),
    };
    writeAppState(nextState);
    res.json(nextState);
  });

  return app;
}

async function startServer() {
  const app = createApiApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  void startServer();
}
