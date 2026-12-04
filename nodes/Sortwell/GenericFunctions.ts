import { createHmac, timingSafeEqual } from 'crypto';
import type {
  IDataObject,
  IExecuteFunctions,
  IHookFunctions,
  IHttpRequestMethods,
  IHttpRequestOptions,
  ILoadOptionsFunctions,
  IWebhookFunctions,
  JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export type SortwellExecutionContext =
  | IExecuteFunctions
  | IHookFunctions
  | ILoadOptionsFunctions
  | IWebhookFunctions;

export interface MappedSortwellError {
  statusCode: number;
  message: string;
}

export function extractHttpStatusCode(error: unknown): number {
  if (!error || typeof error !== 'object') return 500;
  const err = error as Record<string, any>;
  const candidates = [
    err.statusCode,
    err.httpCode,
    err.status,
    err.response?.status,
    err.response?.statusCode,
    err.cause?.statusCode,
  ];
  for (const candidate of candidates) {
    const num = Number(candidate);
    if (Number.isInteger(num) && num >= 400 && num <= 599) {
      return num;
    }
  }
  return 500;
}

function extractBackendErrorMessage(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return typeof error === 'string' ? error : 'Unknown Sortwell API error';
  }
  const err = error as Record<string, any>;
  const bodyError =
    err.response?.data?.error ||
    err.response?.body?.error ||
    err.error?.error ||
    err.description;
  if (typeof bodyError === 'string' && bodyError.trim()) {
    return bodyError.trim();
  }
  if (typeof err.message === 'string' && err.message.trim()) {
    return err.message.trim();
  }
  return 'Unknown Sortwell API error';
}

export function mapSortwellHttpError(error: unknown): MappedSortwellError {
  const statusCode = extractHttpStatusCode(error);
  const backendMessage = extractBackendErrorMessage(error);

  switch (statusCode) {
    case 400:
      return {
        statusCode: 400,
        message: `Sortwell: Invalid request — ${backendMessage}`,
      };
    case 401:
      return {
        statusCode: 401,
        message:
          'Sortwell: Invalid, expired, or deactivated API key. Verify your sw_live_... key at https://app.sortwell.xyz/developers.',
      };
    case 402:
      return {
        statusCode: 402,
        message:
          'Sortwell: Insufficient verification credits. Top up at https://app.sortwell.xyz/billing or check balance with Get Balance & Quota.',
      };
    case 403:
      return {
        statusCode: 403,
        message:
          'Sortwell: Missing required API key scope. Ensure required scopes (verify:write, batches:read, batches:write, webhooks:read, webhooks:write) are enabled at https://app.sortwell.xyz/developers.',
      };
    case 429:
      return {
        statusCode: 429,
        message:
          'Sortwell: Rate limit exceeded. Enable "Retry On Fail" in node Settings or reduce request concurrency.',
      };
    case 504:
      return {
        statusCode: 504,
        message:
          'Sortwell: Verification timed out — the recipient mail server took too long to respond.',
      };
    default:
      return {
        statusCode,
        message: `Sortwell API error (${statusCode}): ${backendMessage}`,
      };
  }
}

export async function sortwellApiRequest(
  this: SortwellExecutionContext,
  method: IHttpRequestMethods,
  endpoint: string,
  body?: IDataObject,
  qs?: IDataObject,
  timeoutMs = 35000,
): Promise<any> {
  const credentials = await this.getCredentials('sortwellApi');
  const baseUrl = ((credentials.baseUrl as string) || 'https://app.sortwell.xyz').replace(
    /\/+$/,
    '',
  );

  const options: IHttpRequestOptions = {
    method,
    url: `${baseUrl}${endpoint}`,
    headers: {
      Accept: 'application/json',
    },
    json: true,
    timeout: timeoutMs,
  };

  if (body && Object.keys(body).length > 0) {
    options.body = body;
  }

  if (qs && Object.keys(qs).length > 0) {
    options.qs = qs;
  }

  try {
    return await this.helpers.httpRequestWithAuthentication.call(this, 'sortwellApi', options);
  } catch (error) {
    const mapped = mapSortwellHttpError(error);
    throw new NodeApiError(this.getNode(), error as JsonObject, {
      message: mapped.message,
      httpCode: String(mapped.statusCode),
    });
  }
}

/**
 * Verifies Sortwell's X-Sortwell-Signature HMAC-SHA256 webhook signature using constant-time comparison.
 */
export function verifySortwellWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string,
): boolean {
  if (!rawBody || !signatureHeader || !secret) {
    return false;
  }

  const normalizedSig = signatureHeader.trim().replace(/^sha256=/i, '');
  if (!normalizedSig) {
    return false;
  }

  const expectedHex = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');

  const sigBuffer = Buffer.from(normalizedSig, 'utf8');
  const expectedBuffer = Buffer.from(expectedHex, 'utf8');

  if (sigBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(sigBuffer, expectedBuffer);
}

/**
 * Parses an inline batch emails parameter (comma/newline-separated string or JSON array) into normalized unique emails.
 */
export function parseBatchEmailsInput(rawInput: unknown): string[] {
  let items: string[] = [];

  if (Array.isArray(rawInput)) {
    items = rawInput.map((item) => String(item));
  } else if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          items = parsed.map((item) => String(item));
        }
      } catch {
        items = trimmed.split(/[\r\n,;]+/);
      }
    } else {
      items = trimmed.split(/[\r\n,;]+/);
    }
  }

  const normalized = items.map((e) => e.trim().toLowerCase()).filter((e) => e.length > 0);
  return Array.from(new Set(normalized));
}
