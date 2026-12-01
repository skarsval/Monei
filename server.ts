import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

function extractBodyText(payload?: GmailPayloadPart): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data).replace(/\s+/g, ' ').trim();
  }
  if (payload.parts && payload.parts.length > 0) {
    const plain = payload.parts.find((p) => p.mimeType === 'text/plain');
    if (plain) {
      const text = extractBodyText(plain);
      if (text) return text;
    }
    for (const part of payload.parts) {
      const text = extractBodyText(part);
      if (text) return text;
    }
  }
  if (payload.mimeType === 'text/html' && payload.body?.data) {
    return stripHtml(decodeBase64Url(payload.body.data));
  }
  if (payload.body?.data) {
    return stripHtml(decodeBase64Url(payload.body.data));
  }
  return '';
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

interface RawGmailEmail {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  bodyPreview: string;
}

async function parseGmailApiError(
  res: globalThis.Response,
): Promise<{ statusCode: number; code: string; userMessage: string; detail: string }> {
  const rawText = await res.text();
  let reason = '';
  let apiMessage = '';

  try {
    const parsed = JSON.parse(rawText) as {
      error?: {
        message?: string;
        status?: string;
        errors?: Array<{ reason?: string; message?: string }>;
      };
    };
    reason = parsed.error?.errors?.[0]?.reason || parsed.error?.status || '';
    apiMessage =
      parsed.error?.errors?.[0]?.message || parsed.error?.message || '';
  } catch {
    apiMessage = rawText.slice(0, 200);
  }

  if (
    res.status === 403 &&
    (reason === 'insufficientPermissions' ||
      reason === 'PERMISSION_DENIED' ||
      apiMessage.toLowerCase().includes('insufficient'))
  ) {
    return {
      statusCode: 403,
      code: 'INSUFFICIENT_SCOPE',
      userMessage:
        'Falta autorizar el permiso de lectura de Gmail. Vuelve a conectar tu cuenta y marca la casilla de Gmail.',
      detail: `${res.status} ${reason}: ${apiMessage}`,
    };
  }

  if (
    res.status === 403 &&
    (reason === 'accessNotConfigured' ||
      reason === 'SERVICE_DISABLED' ||
      apiMessage.toLowerCase().includes('has not been used'))
  ) {
    return {
      statusCode: 403,
      code: 'API_DISABLED',
      userMessage:
        'La API de Gmail se está activando o no está habilitada en el proyecto. Intenta de nuevo en un momento.',
      detail: `${res.status} ${reason}: ${apiMessage}`,
    };
  }

  return {
    statusCode: 401,
    code: 'TOKEN_EXPIRED',
    userMessage:
      'Tu sesión temporal de Gmail expiró o no es válida. Vuelve a conectar tu Gmail para continuar.',
    detail: `${res.status} ${reason || 'unauthorized'}: ${apiMessage}`,
  };
}

function safeIsoDate(internalDate?: string, dateHeader?: string): string {
  if (internalDate && /^\d+$/.test(internalDate)) {
    const d = new Date(Number(internalDate));
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  if (dateHeader) {
    const d = new Date(dateHeader);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

async function fetchFinancialGmailMessages(
  accessToken: string,
  maxMessages: number,
): Promise<{ emailAddress: string; messages: RawGmailEmail[] }> {
  const profileRes = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/profile',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (profileRes.status === 401 || profileRes.status === 403) {
    const parsedErr = await parseGmailApiError(profileRes);
    const err = new Error(parsedErr.userMessage) as Error & {
      statusCode?: number;
      code?: string;
      detail?: string;
    };
    err.statusCode = parsedErr.statusCode;
    err.code = parsedErr.code;
    err.detail = parsedErr.detail;
    throw err;
  }
  if (!profileRes.ok) {
    throw new Error(`No se pudo consultar el perfil de Gmail (${profileRes.status}).`);
  }

  const profileData = (await profileRes.json()) as { emailAddress?: string };
  const emailAddress = profileData.emailAddress || '';

  const financeQuery =
    '(compra OR recibo OR comprobante OR pago OR transferencia OR factura OR suscripcion OR cuota OR yape OR plin OR bcp OR bbva OR interbank OR scotiabank OR mercadopago OR rappi OR uber OR netflix OR spotify OR amazon OR order OR receipt OR payment OR invoice)';

  const listUrl = new URL(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages',
  );
  listUrl.searchParams.set('maxResults', String(Math.min(maxMessages, 20)));
  listUrl.searchParams.set('q', financeQuery);

  let listRes = await fetch(listUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (listRes.status === 401 || listRes.status === 403) {
    const parsedErr = await parseGmailApiError(listRes);
    const err = new Error(parsedErr.userMessage) as Error & {
      statusCode?: number;
      code?: string;
      detail?: string;
    };
    err.statusCode = parsedErr.statusCode;
    err.code = parsedErr.code;
    err.detail = parsedErr.detail;
    throw err;
  }
  if (!listRes.ok) {
    throw new Error(`No se pudieron listar tus correos de Gmail (${listRes.status}).`);
  }

  let listData = (await listRes.json()) as {
    messages?: Array<{ id: string; threadId: string }>;
  };

  // If no messages matched the strict query, fetch recent inbox messages so the user gets feedback
  if (!listData.messages || listData.messages.length === 0) {
    const fallbackUrl = new URL(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages',
    );
    fallbackUrl.searchParams.set('maxResults', '10');
    listRes = await fetch(fallbackUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (listRes.ok) {
      listData = (await listRes.json()) as {
        messages?: Array<{ id: string; threadId: string }>;
      };
    }
  }

  const messageRefs = (listData.messages || []).slice(0, maxMessages);
  const fetched = await Promise.all(
    messageRefs.map(async (ref): Promise<RawGmailEmail | null> => {
      try {
        const msgRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=full`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          },
        );
        if (!msgRes.ok) return null;

        const msgData = (await msgRes.json()) as {
          id: string;
          snippet?: string;
          internalDate?: string;
          payload?: GmailPayloadPart & {
            headers?: Array<{ name: string; value: string }>;
          };
        };

        const headers = msgData.payload?.headers || [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name.toLowerCase() === name.toLowerCase())
            ?.value || '';

        const subject = getHeader('Subject') || '(Sin asunto)';
        const from = getHeader('From') || '';
        const dateHeader = getHeader('Date');
        const isoDate = safeIsoDate(msgData.internalDate, dateHeader);

        const bodyText = extractBodyText(msgData.payload);
        return {
          id: msgData.id,
          subject,
          from,
          date: isoDate,
          snippet: (msgData.snippet || '').slice(0, 260),
          bodyPreview: (bodyText || msgData.snippet || '').slice(0, 950),
        };
      } catch {
        return null;
      }
    }),
  );

  return {
    emailAddress,
    messages: fetched.filter((m): m is RawGmailEmail => m !== null),
  };
}

interface CorrectionHistoryItem {
  merchantPattern: string;
  preferredKind: string;
  preferredCategory: string;
  preferredRecurrence: string;
  note?: string;
}

async function classifyGmailMessagesWithGemini(
  emailAddress: string,
  messages: RawGmailEmail[],
  correctionsHistory: CorrectionHistoryItem[] | undefined,
  preferredCurrency: string | undefined,
) {
  if (messages.length === 0) {
    return {
      emailAddress,
      scannedCount: 0,
      movements: [],
      summaryNote:
        'Revisé tu bandeja de Gmail y no encontré comprobantes ni recibos recientes todavía.',
    };
  }

  const ai = getGeminiClient();
  const learnedRulesText =
    Array.isArray(correctionsHistory) && correctionsHistory.length > 0
      ? JSON.stringify(correctionsHistory.slice(0, 30))
      : 'Ninguna corrección previa aún.';

  const systemInstruction = `Eres el motor de clasificación inteligente de "monei.", una app financiera amable, femenina y sin culpas acompañada por Monei Ramen.
Analiza los correos reales de Gmail proporcionados y extrae ÚNICAMENTE aquellos que correspondan a movimientos financieros reales (compras, recibos, pagos de servicios, suscripciones, cuotas, ingresos/abonos o transferencias).
Ignora newsletters promocionales, publicidad o correos sin un monto/transacción real.

Reglas clave:
1. Aplica primero las correcciones aprendidas de la usuaria: ${learnedRulesText}
2. Diferencia cuidadosamente una COMPRA ("gasto") de una TRANSFERENCIA ENTRE CUENTAS PROPIAS ("transferencia_propia") para no contar dos veces el mismo dinero. Si un correo muestra una transferencia y no queda claro si es hacia una cuenta propia o un pago a tercero, marca confidence="dudosa", needsReview=true, y redacta un "moneiQuestion" dulce y breve en español (ej: "¿Esta transferencia fue a una cuenta tuya para no contarla dos veces?").
3. Identifica suscripciones recurrentes ("suscripcion", recurrence="recurrente") y compras en cuotas ("cuota", con installmentInfo si se mencionan cuotas, o null si no aplica).
4. Categorías permitidas exactamente: "Compras", "Comida", "Servicios", "Suscripciones", "Transporte", "Salud", "Entretenimiento", "Otros".
5. Moneda por defecto si no es explícita: "${preferredCurrency || 'PEN'}".`;

  const promptPayload = messages.map((m) => ({
    id: m.id,
    date: m.date,
    from: m.from,
    subject: m.subject,
    preview: m.bodyPreview,
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Clasifica estos ${messages.length} correos de Gmail de ${emailAddress || 'usuaria'}:\n${JSON.stringify(promptPayload)}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summaryNote: {
            type: Type.STRING,
            description:
              'Breve mensaje afectuoso de Monei Ramen resumiendo lo encontrado en los correos.',
          },
          movements: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                emailId: { type: Type.STRING },
                merchant: { type: Type.STRING },
                amount: { type: Type.NUMBER },
                currency: { type: Type.STRING },
                date: { type: Type.STRING },
                kind: {
                  type: Type.STRING,
                  description:
                    'gasto | ingreso | transferencia_propia | suscripcion | cuota',
                },
                recurrence: {
                  type: Type.STRING,
                  description: 'fijo | variable | espontaneo | recurrente',
                },
                category: {
                  type: Type.STRING,
                  description:
                    'Compras | Comida | Servicios | Suscripciones | Transporte | Salud | Entretenimiento | Otros',
                },
                installmentCurrent: { type: Type.INTEGER },
                installmentTotal: { type: Type.INTEGER },
                interestFree: { type: Type.BOOLEAN },
                confidence: {
                  type: Type.STRING,
                  description: 'alta | media | dudosa',
                },
                needsReview: { type: Type.BOOLEAN },
                moneiQuestion: { type: Type.STRING },
              },
              required: [
                'emailId',
                'merchant',
                'amount',
                'currency',
                'date',
                'kind',
                'recurrence',
                'category',
                'confidence',
                'needsReview',
              ],
            },
          },
        },
        required: ['summaryNote', 'movements'],
      },
    },
  });

  const rawJson = (response.text || '{}')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  const parsed = JSON.parse(rawJson || '{}') as {
    summaryNote?: string;
    movements?: Array<{
      emailId: string;
      merchant: string;
      amount: number;
      currency: string;
      date: string;
      kind: string;
      recurrence: string;
      category: string;
      installmentCurrent?: number;
      installmentTotal?: number;
      interestFree?: boolean;
      confidence: string;
      needsReview: boolean;
      moneiQuestion?: string;
    }>;
  };

  const msgMap = new Map(messages.map((m) => [m.id, m]));
  const validKinds = new Set([
    'gasto',
    'ingreso',
    'transferencia_propia',
    'suscripcion',
    'cuota',
  ]);
  const validRecurrences = new Set([
    'fijo',
    'variable',
    'espontaneo',
    'recurrente',
  ]);
  const validCategories = new Set([
    'Compras',
    'Comida',
    'Servicios',
    'Suscripciones',
    'Transporte',
    'Salud',
    'Entretenimiento',
    'Otros',
  ]);

  const normalizedMovements = (parsed.movements || [])
    .filter((m) => Number.isFinite(m.amount) && m.amount > 0)
    .map((m) => {
      const orig = msgMap.get(m.emailId);
      const hasInstallment =
        m.kind === 'cuota' &&
        typeof m.installmentTotal === 'number' &&
        m.installmentTotal > 1;
      return {
        id: `gmail_${m.emailId}`,
        source: 'gmail' as const,
        merchant: m.merchant || 'Comercio detectado',
        amount: Number(m.amount.toFixed(2)),
        currency: m.currency || preferredCurrency || 'PEN',
        date: m.date || orig?.date || new Date().toISOString().slice(0, 10),
        kind: validKinds.has(m.kind) ? m.kind : 'gasto',
        recurrence: validRecurrences.has(m.recurrence)
          ? m.recurrence
          : 'variable',
        category: validCategories.has(m.category) ? m.category : 'Otros',
        installmentInfo: hasInstallment
          ? {
              current: m.installmentCurrent || 1,
              total: m.installmentTotal || 12,
              interestFree: Boolean(m.interestFree),
            }
          : null,
        confidence:
          m.confidence === 'alta' ||
          m.confidence === 'media' ||
          m.confidence === 'dudosa'
            ? m.confidence
            : 'media',
        needsReview: Boolean(m.needsReview || m.confidence === 'dudosa'),
        moneiQuestion:
          m.moneiQuestion ||
          (m.needsReview
            ? '¿Confirmas si este movimiento es un gasto tuyo o una transferencia propia?'
            : undefined),
        emailSubject: orig?.subject,
        emailFrom: orig?.from,
        emailSnippet: orig?.snippet,
      };
    });

  return {
    emailAddress,
    scannedCount: messages.length,
    movements: normalizedMovements,
    summaryNote:
      parsed.summaryNote ||
      `Revisé ${messages.length} correos recientes y organicé ${normalizedMovements.length} movimientos para ti. ♡`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/gmail/classify', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        emailAddress?: string;
        messages?: RawGmailEmail[];
        correctionsHistory?: CorrectionHistoryItem[];
        preferredCurrency?: string;
      };
      const messages = Array.isArray(body.messages)
        ? body.messages.slice(0, 20)
        : [];
      const result = await classifyGmailMessagesWithGemini(
        body.emailAddress || '',
        messages,
        body.correctionsHistory,
        body.preferredCurrency,
      );
      res.json(result);
    } catch (error: unknown) {
      const err = error as Error;
      console.error('Error in /api/gmail/classify:', err.message);
      res.status(500).json({
        error: err.message || 'No se pudieron clasificar los recibos.',
      });
    }
  });

  app.post(
    '/api/gmail/sync-and-classify',
    async (req: Request, res: Response) => {
      try {
        const token = extractBearerToken(req);
        if (!token) {
          res.status(401).json({
            error: 'Se requiere autorización de Gmail para leer tus recibos.',
          });
          return;
        }

        const body = (req.body || {}) as {
          correctionsHistory?: CorrectionHistoryItem[];
          preferredCurrency?: string;
          maxMessages?: number;
        };

        const maxMessages =
          typeof body.maxMessages === 'number'
            ? Math.min(Math.max(body.maxMessages, 1), 20)
            : 15;

        const { emailAddress, messages } = await fetchFinancialGmailMessages(
          token,
          maxMessages,
        );

        const result = await classifyGmailMessagesWithGemini(
          emailAddress,
          messages,
          body.correctionsHistory,
          body.preferredCurrency,
        );

        res.json(result);
      } catch (error: unknown) {
        const err = error as Error & {
          statusCode?: number;
          code?: string;
          detail?: string;
        };
        const status = err.statusCode || 500;
        if (status === 401 || status === 403) {
          console.warn(
            `Gmail auth status (${status}): ${err.detail || err.message}`,
          );
        } else {
          console.error('Error in /api/gmail/sync-and-classify:', err.message);
        }
        res.status(status).json({
          code: err.code || (status === 401 ? 'TOKEN_EXPIRED' : 'GMAIL_ERROR'),
          error:
            err.message || 'No se pudo sincronizar con Gmail en este momento.',
        });
      }
    },
  );

  app.post('/api/goals/evaluate', async (req: Request, res: Response) => {
    try {
      const {
        title,
        targetAmount,
        monthlyAvailable,
        installmentMonths,
        interestRateMonthly,
        currencySymbol,
      } = req.body as {
        title: string;
        targetAmount: number;
        monthlyAvailable: number;
        installmentMonths: number;
        interestRateMonthly: number;
        currencySymbol: string;
      };

      if (!title || !Number.isFinite(targetAmount) || targetAmount <= 0) {
        res.status(400).json({ error: 'Datos de meta inválidos.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Evalúa esta compra deseada para una usuaria de monei.:
- Artículo: ${title}
- Precio: ${currencySymbol} ${targetAmount}
- Margen mensual disponible tras compromisos y gastos: ${currencySymbol} ${monthlyAvailable}
- Opción financiada evaluada: ${installmentMonths} cuotas con tasa mensual aproximada de ${interestRateMonthly}%`,
        config: {
          systemInstruction: `Eres Monei Ramen, un tierno bowl de ramen de cerámica perlada que acompaña las finanzas de mujeres con dulzura, cero culpas y claridad práctica.
Responde en máximo 3 oraciones cálidas en español: compara ahorrar mes a mes vs. comprar en cuotas, señala cómo encaja con su margen mensual sin presionarla, y cierra con calma ("Vamos poquito a poquito, bonita ♡").`,
        },
      });

      res.json({
        advice: (response.text || '').trim(),
      });
    } catch (error: unknown) {
      const err = error as Error;
      console.error('Error in /api/goals/evaluate:', err.message);
      res.status(500).json({
        error: err.message || 'No se pudo obtener el consejo de Monei.',
      });
    }
  });

  app.post('/api/insights/explain', async (req: Request, res: Response) => {
    try {
      const {
        monthlyIncome,
        totalExpenses,
        totalFixed,
        totalSavings,
        topCategory,
        currencySymbol,
      } = req.body as {
        monthlyIncome: number;
        totalExpenses: number;
        totalFixed: number;
        totalSavings: number;
        topCategory: string;
        currencySymbol: string;
      };

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Resume con cariño qué significan estos números del mes:
- Ingresos del mes: ${currencySymbol} ${monthlyIncome}
- Gastos registrados: ${currencySymbol} ${totalExpenses} (categoría principal: ${topCategory || 'General'})
- Compromisos fijos: ${currencySymbol} ${totalFixed}
- Ahorro acumulado: ${currencySymbol} ${totalSavings}`,
        config: {
          systemInstruction: `Eres Monei Ramen. Explica de forma simple, cercana y sin juicios qué significan estos gastos y sugiere una pequeña idea realista para cuidar su dinerito este mes. Nunca hagas sentir culpable a la usuaria. Máximo 3 oraciones en español.`,
        },
      });

      res.json({
        explanation: (response.text || '').trim(),
      });
    } catch (error: unknown) {
      const err = error as Error;
      console.error('Error in /api/insights/explain:', err.message);
      res.status(500).json({
        error: err.message || 'No se pudo generar la explicación en este momento.',
      });
    }
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Ruta de API no encontrada.' });
  });

  app.use(
    (
      err: Error & { status?: number; statusCode?: number },
      req: Request,
      res: Response,
      next: express.NextFunction,
    ) => {
      if (req.path.startsWith('/api/')) {
        const status = err.statusCode || err.status || 500;
        res.status(status).json({
          error: err.message || 'Error interno en el servidor.',
        });
        return;
      }
      next(err);
    },
  );

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`monei. server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
