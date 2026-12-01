import type {
  ExpenseCategory,
  LearnedRule,
  Movement,
  MovementKind,
  MovementRecurrence,
} from '../types/monei';

export interface SanitizedGmailEmail {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  bodyPreview: string;
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

export async function safeReadJson<T>(
  res: Response,
): Promise<{ ok: boolean; status: number; data: T | null; isHtml: boolean; textError: string }> {
  const raw = await res.text();
  const trimmed = raw.trim();
  const contentType = res.headers.get('content-type') || '';
  const looksLikeHtml =
    trimmed.startsWith('<') || contentType.toLowerCase().includes('text/html');

  if (!trimmed) {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      isHtml: false,
      textError: `Respuesta vacía del servidor (${res.status}).`,
    };
  }

  if (looksLikeHtml) {
    return {
      ok: false,
      status: res.status,
      data: null,
      isHtml: true,
      textError: `El servicio respondió con una página web en lugar de datos (${res.status}).`,
    };
  }

  try {
    const data = JSON.parse(trimmed) as T;
    return {
      ok: res.ok,
      status: res.status,
      data,
      isHtml: false,
      textError: '',
    };
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      isHtml: false,
      textError: `No se pudo interpretar la respuesta (${res.status}).`,
    };
  }
}

function decodeBase64UrlBrowser(data: string): string {
  try {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4;
    const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '';
  }
}

function stripHtmlText(raw: string): string {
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

function extractBodyText(payload?: GmailPayloadPart): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64UrlBrowser(payload.body.data).replace(/\s+/g, ' ').trim();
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
  if (payload.body?.data) {
    return stripHtmlText(decodeBase64UrlBrowser(payload.body.data));
  }
  return '';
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

export class GmailAuthError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 401) {
    super(message);
    this.statusCode = statusCode;
  }
}

function interpretGmailError(
  status: number,
  parsed: {
    error?: {
      message?: string;
      status?: string;
      errors?: Array<{ reason?: string; message?: string }>;
    };
  } | null,
): GmailAuthError {
  const reason = parsed?.error?.errors?.[0]?.reason || parsed?.error?.status || '';
  const msg = parsed?.error?.errors?.[0]?.message || parsed?.error?.message || '';

  if (
    status === 403 &&
    (reason === 'insufficientPermissions' ||
      reason === 'PERMISSION_DENIED' ||
      msg.toLowerCase().includes('insufficient'))
  ) {
    return new GmailAuthError(
      'Falta marcar la casilla de lectura de Gmail al iniciar sesión con Google. Conéctate de nuevo y marca el permiso de Gmail.',
      403,
    );
  }
  if (
    status === 403 &&
    (reason === 'accessNotConfigured' ||
      reason === 'SERVICE_DISABLED' ||
      msg.toLowerCase().includes('has not been used'))
  ) {
    return new GmailAuthError(
      'La API de Gmail aún se está activando en Google Cloud. Intenta nuevamente en un momento.',
      403,
    );
  }
  return new GmailAuthError(
    'Tu sesión temporal de Gmail expiró o no es válida. Vuelve a conectar tu Gmail para continuar.',
    401,
  );
}

export async function fetchGmailMessagesDirectly(
  accessToken: string,
  maxMessages = 15,
): Promise<{ emailAddress: string; messages: SanitizedGmailEmail[] }> {
  const profileRes = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/profile',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  const profileParsed = await safeReadJson<{
    emailAddress?: string;
    error?: {
      message?: string;
      status?: string;
      errors?: Array<{ reason?: string; message?: string }>;
    };
  }>(profileRes);

  if (profileRes.status === 401 || profileRes.status === 403) {
    throw interpretGmailError(profileRes.status, profileParsed.data);
  }
  if (!profileRes.ok || !profileParsed.data) {
    throw new Error(
      profileParsed.textError ||
        `No se pudo consultar tu perfil de Gmail (${profileRes.status}).`,
    );
  }

  const emailAddress = profileParsed.data.emailAddress || '';
  const financeQuery =
    '(compra OR recibo OR comprobante OR pago OR transferencia OR factura OR suscripcion OR cuota OR yape OR plin OR bcp OR bbva OR interbank OR scotiabank OR mercadopago OR rappi OR uber OR netflix OR spotify OR amazon OR order OR receipt OR payment OR invoice)';

  const listUrl = new URL(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages',
  );
  listUrl.searchParams.set('maxResults', String(Math.min(maxMessages, 15)));
  listUrl.searchParams.set('q', financeQuery);

  let listRes = await fetch(listUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  let listParsed = await safeReadJson<{
    messages?: Array<{ id: string; threadId: string }>;
    error?: {
      message?: string;
      status?: string;
      errors?: Array<{ reason?: string; message?: string }>;
    };
  }>(listRes);

  if (listRes.status === 401 || listRes.status === 403) {
    throw interpretGmailError(listRes.status, listParsed.data);
  }
  if (!listRes.ok) {
    throw new Error(
      listParsed.textError ||
        `No se pudieron listar tus correos de Gmail (${listRes.status}).`,
    );
  }

  if (!listParsed.data?.messages || listParsed.data.messages.length === 0) {
    const fallbackUrl = new URL(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages',
    );
    fallbackUrl.searchParams.set('maxResults', '10');
    listRes = await fetch(fallbackUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    listParsed = await safeReadJson(listRes);
  }

  const refs = (listParsed.data?.messages || []).slice(0, maxMessages);
  if (refs.length === 0) {
    return { emailAddress, messages: [] };
  }

  const detailed = await Promise.all(
    refs.map(async (ref): Promise<SanitizedGmailEmail | null> => {
      try {
        const msgRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=full`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          },
        );
        const msgParsed = await safeReadJson<{
          id: string;
          snippet?: string;
          internalDate?: string;
          payload?: GmailPayloadPart & {
            headers?: Array<{ name: string; value: string }>;
          };
        }>(msgRes);
        if (!msgRes.ok || !msgParsed.data) return null;

        const msgData = msgParsed.data;
        const headers = msgData.payload?.headers || [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name.toLowerCase() === name.toLowerCase())
            ?.value || '';

        const subject = getHeader('Subject') || '(Sin asunto)';
        const from = getHeader('From') || '';
        const isoDate = safeIsoDate(msgData.internalDate, getHeader('Date'));
        const bodyText = extractBodyText(msgData.payload);

        return {
          id: msgData.id,
          subject,
          from,
          date: isoDate,
          snippet: (msgData.snippet || '').slice(0, 260),
          bodyPreview: (bodyText || msgData.snippet || '').slice(0, 900),
        };
      } catch {
        return null;
      }
    }),
  );

  return {
    emailAddress,
    messages: detailed.filter((m): m is SanitizedGmailEmail => m !== null),
  };
}

/**
 * Deterministic fallback classifier when the server AI route is temporarily unreachable.
 * Processes ONLY real emails fetched from the user's Gmail.
 */
export function classifyGmailMessagesLocally(
  messages: SanitizedGmailEmail[],
  learnedRules: LearnedRule[],
  preferredCurrency: string,
): { summaryNote: string; movements: Movement[] } {
  const movements: Movement[] = [];

  for (const msg of messages) {
    const text = `${msg.subject} ${msg.bodyPreview}`.toLowerCase();
    const amountMatch =
      /(?:s\/|pen|usd|\$|€|eur|mxn)\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i.exec(
        `${msg.subject} ${msg.bodyPreview}`,
      );
    if (!amountMatch) continue;

    const rawNum = amountMatch[1].replace(/,/g, '');
    const amount = Number(rawNum);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const senderNameMatch = /^"?([^"<]+)"?\s*</.exec(msg.from);
    const merchant =
      (senderNameMatch ? senderNameMatch[1].trim() : '') ||
      msg.subject.slice(0, 36);

    const matchedRule = learnedRules.find((r) =>
      `${merchant} ${msg.subject}`
        .toLowerCase()
        .includes(r.merchantPattern.toLowerCase()),
    );

    let kind: MovementKind = 'gasto';
    let category: ExpenseCategory = 'Otros';
    let recurrence: MovementRecurrence = 'variable';
    let needsReview = false;
    let moneiQuestion: string | undefined;

    if (matchedRule) {
      kind = matchedRule.preferredKind;
      category = matchedRule.preferredCategory;
      recurrence = matchedRule.preferredRecurrence;
    } else if (/transferencia|yape|plin|entre cuentas/i.test(text)) {
      kind = 'gasto';
      needsReview = true;
      moneiQuestion =
        '¿Esta transferencia fue hacia una cuenta tuya para no contarla dos veces?';
    } else if (/netflix|spotify|disney|apple|suscripci|membres/i.test(text)) {
      kind = 'suscripcion';
      category = 'Suscripciones';
      recurrence = 'recurrente';
    } else if (/uber|cabify|didi|peaje|transporte/i.test(text)) {
      category = 'Transporte';
    } else if (/rappi|pedidosya|restaur|caf|comida|starbucks/i.test(text)) {
      category = 'Comida';
    } else if (/luz|agua|internet|telefon|claro|movistar|entel/i.test(text)) {
      category = 'Servicios';
      recurrence = 'fijo';
    } else if (/farmacia|clínica|clinica|salud/i.test(text)) {
      category = 'Salud';
    } else if (/abono|depósito|deposito|sueldo|te enviaron/i.test(text)) {
      kind = 'ingreso';
    }

    movements.push({
      id: `gmail_${msg.id}`,
      source: 'gmail',
      merchant,
      amount: Number(amount.toFixed(2)),
      currency: preferredCurrency,
      date: msg.date,
      kind,
      recurrence,
      category,
      installmentInfo: null,
      confidence: needsReview ? 'dudosa' : 'media',
      needsReview,
      moneiQuestion,
      emailSubject: msg.subject,
      emailFrom: msg.from,
      emailSnippet: msg.snippet,
    });
  }

  return {
    summaryNote: `Revisé ${messages.length} correos de tu Gmail y organicé ${movements.length} movimiento(s) para ti. ♡`,
    movements,
  };
}
