import { createHmac } from 'crypto';
import { describe, expect, it, vi } from 'vitest';
import { NodeApiError } from 'n8n-workflow';
import {
  mapSortwellHttpError,
  parseBatchEmailsInput,
  sortwellApiRequest,
  verifySortwellWebhookSignature,
} from '../nodes/Sortwell/GenericFunctions';

describe('GenericFunctions', () => {
  describe('mapSortwellHttpError', () => {
    it.each([
      [400, 'Invalid request'],
      [401, 'Invalid, expired, or deactivated API key'],
      [402, 'Insufficient verification credits'],
      [403, 'Missing required API key scope'],
      [429, 'Rate limit exceeded'],
      [504, 'Verification timed out'],
    ])('maps HTTP %i to actionable message', (status, expectedSnippet) => {
      const mapped = mapSortwellHttpError({
        statusCode: status,
        response: { body: { error: 'Backend detail' } },
      });
      expect(mapped.statusCode).toBe(status);
      expect(mapped.message).toContain(expectedSnippet);
    });

    it('extracts status from nested response.status', () => {
      const mapped = mapSortwellHttpError({ response: { status: 402 } });
      expect(mapped.statusCode).toBe(402);
      expect(mapped.message).toContain('app.sortwell.xyz/billing');
    });
  });

  describe('verifySortwellWebhookSignature', () => {
    const secret = 'whsec_test_secret_12345';
    const rawBody = JSON.stringify({ id: 'evt_1', event: 'batch.completed', data: { validCount: 10 } });
    const validSig = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');

    it('returns true for a valid HMAC-SHA256 hex signature', () => {
      expect(verifySortwellWebhookSignature(rawBody, validSig, secret)).toBe(true);
    });

    it('accepts optional sha256= prefix', () => {
      expect(verifySortwellWebhookSignature(rawBody, `sha256=${validSig}`, secret)).toBe(true);
    });

    it('returns false for tampered payload or wrong secret', () => {
      expect(verifySortwellWebhookSignature(`${rawBody} `, validSig, secret)).toBe(false);
      expect(verifySortwellWebhookSignature(rawBody, validSig, 'whsec_wrong')).toBe(false);
      expect(verifySortwellWebhookSignature(rawBody, 'deadbeef', secret)).toBe(false);
      expect(verifySortwellWebhookSignature('', validSig, secret)).toBe(false);
    });
  });

  describe('parseBatchEmailsInput', () => {
    it('parses comma/newline/semicolon lists and deduplicates case-insensitively', () => {
      const result = parseBatchEmailsInput(
        'Alice@Company.com, bob@company.com\nalice@company.com; CAROL@company.com ',
      );
      expect(result).toEqual([
        'alice@company.com',
        'bob@company.com',
        'carol@company.com',
      ]);
    });

    it('parses JSON array strings and native arrays', () => {
      expect(parseBatchEmailsInput('["A@test.com", "b@test.com", "a@test.com"]')).toEqual([
        'a@test.com',
        'b@test.com',
      ]);
      expect(parseBatchEmailsInput(['X@test.com', 'Y@test.com'])).toEqual([
        'x@test.com',
        'y@test.com',
      ]);
    });
  });

  describe('sortwellApiRequest', () => {
    it('strips trailing slashes from baseUrl and sets 35000ms default timeout', async () => {
      const httpRequestWithAuthentication = vi.fn().mockResolvedValue({ success: true });
      const ctx: any = {
        getCredentials: vi.fn().mockResolvedValue({
          apiKey: 'sw_live_test',
          baseUrl: 'https://app.sortwell.xyz///',
        }),
        getNode: vi.fn().mockReturnValue({ name: 'Sortwell' }),
        helpers: { httpRequestWithAuthentication },
      };

      await sortwellApiRequest.call(ctx, 'POST', '/api/v1/verify', { email: 'a@b.com' });

      expect(httpRequestWithAuthentication).toHaveBeenCalledWith('sortwellApi', {
        method: 'POST',
        url: 'https://app.sortwell.xyz/api/v1/verify',
        headers: { Accept: 'application/json' },
        body: { email: 'a@b.com' },
        json: true,
        timeout: 35000,
      });
    });

    it('wraps HTTP errors into NodeApiError with mapped status', async () => {
      const httpRequestWithAuthentication = vi
        .fn()
        .mockRejectedValue({ statusCode: 402, message: 'Payment Required' });
      const ctx: any = {
        getCredentials: vi.fn().mockResolvedValue({
          apiKey: 'sw_live_test',
          baseUrl: 'https://app.sortwell.xyz',
        }),
        getNode: vi.fn().mockReturnValue({ name: 'Sortwell' }),
        helpers: { httpRequestWithAuthentication },
      };

      await expect(
        sortwellApiRequest.call(ctx, 'POST', '/api/v1/verify', { email: 'a@b.com' }),
      ).rejects.toThrow(NodeApiError);
    });
  });
});
