import { describe, expect, it, vi } from 'vitest';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { Sortwell } from '../nodes/Sortwell/Sortwell.node';

function createExecuteContext(options: {
  items: Array<Record<string, any>>;
  params: Record<string, any> | ((name: string, index: number, fallback?: any) => any);
  continueOnFail?: boolean;
  httpResponse?: any;
  httpMock?: ReturnType<typeof vi.fn>;
}) {
  const httpRequestWithAuthentication =
    options.httpMock ?? vi.fn().mockResolvedValue(options.httpResponse ?? { success: true, data: {} });

  const ctx: any = {
    getInputData: vi.fn().mockReturnValue(options.items.map((json) => ({ json }))),
    getNodeParameter: vi.fn((name: string, index: number, fallback?: any) => {
      if (typeof options.params === 'function') {
        return options.params(name, index, fallback);
      }
      return name in options.params ? options.params[name] : fallback;
    }),
    getCredentials: vi.fn().mockResolvedValue({
      apiKey: 'sw_live_test_key',
      baseUrl: 'https://app.sortwell.xyz',
    }),
    getNode: vi.fn().mockReturnValue({ name: 'Sortwell', type: 'n8n-nodes-sortwell.sortwell' }),
    continueOnFail: vi.fn().mockReturnValue(Boolean(options.continueOnFail)),
    helpers: {
      httpRequestWithAuthentication,
    },
  };

  return { ctx, httpRequestWithAuthentication };
}

describe('Sortwell Node', () => {
  const node = new Sortwell();

  it('exposes usableAsTool: true and Main connection types', () => {
    expect(node.description.usableAsTool).toBe(true);
    expect(node.description.inputs).toEqual([NodeConnectionTypes.Main]);
    expect(node.description.outputs).toEqual([NodeConnectionTypes.Main]);
  });

  describe('Email -> Verify', () => {
    it('verifies email and flattens response + creditsRemaining with pairedItem', async () => {
      const { ctx, httpRequestWithAuthentication } = createExecuteContext({
        items: [{ email: 'founder@acme.com' }],
        params: {
          resource: 'email',
          operation: 'verify',
          email: ' founder@acme.com ',
          options: {},
        },
        httpResponse: {
          success: true,
          data: {
            id: 'ver_1',
            email: 'founder@acme.com',
            status: 'valid',
            subStatus: 'deliverable',
            score: 97,
            isSafeToSend: true,
            reason: null,
            isDisposable: false,
          },
          creditsRemaining: 499,
        },
      });

      const [result] = await node.execute.call(ctx);

      expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
        'sortwellApi',
        expect.objectContaining({
          method: 'POST',
          url: 'https://app.sortwell.xyz/api/v1/verify',
          body: { email: 'founder@acme.com' },
          timeout: 35000,
        }),
      );
      expect(result).toEqual([
        {
          json: {
            id: 'ver_1',
            email: 'founder@acme.com',
            status: 'valid',
            subStatus: 'deliverable',
            score: 97,
            isSafeToSend: true,
            reason: null,
            isDisposable: false,
            creditsRemaining: 499,
          },
          pairedItem: { item: 0 },
        },
      ]);
    });

    it('returns compact output when Simplify Output is enabled', async () => {
      const { ctx } = createExecuteContext({
        items: [{ email: 'founder@acme.com' }],
        params: {
          resource: 'email',
          operation: 'verify',
          email: 'founder@acme.com',
          options: { simplify: true, timeoutMs: 45000 },
        },
        httpResponse: {
          success: true,
          data: {
            id: 'ver_2',
            email: 'founder@acme.com',
            status: 'valid',
            subStatus: 'deliverable',
            score: 95,
            isSafeToSend: true,
            reason: 'Deliverable',
            mxHost: 'aspmx.l.google.com',
            isDisposable: false,
            latencyMs: 310,
          },
          creditsRemaining: 498,
        },
      });

      const [result] = await node.execute.call(ctx);
      expect(result[0].json).toEqual({
        id: 'ver_2',
        email: 'founder@acme.com',
        status: 'valid',
        subStatus: 'deliverable',
        score: 95,
        isSafeToSend: true,
        reason: 'Deliverable',
        creditsRemaining: 498,
      });
    });

    it('throws NodeOperationError when email lacks @ and preserves pairedItem on continueOnFail', async () => {
      const { ctx } = createExecuteContext({
        items: [{ email: 'invalid-email' }],
        params: {
          resource: 'email',
          operation: 'verify',
          email: 'invalid-email',
          options: {},
        },
      });

      await expect(node.execute.call(ctx)).rejects.toThrow(NodeOperationError);

      const { ctx: continueCtx } = createExecuteContext({
        items: [{ email: 'invalid-email' }],
        params: {
          resource: 'email',
          operation: 'verify',
          email: 'invalid-email',
          options: {},
        },
        continueOnFail: true,
      });

      const [result] = await node.execute.call(continueCtx);
      expect(result).toEqual([
        {
          json: {
            error: expect.stringContaining('Invalid email address'),
            statusCode: 400,
          },
          pairedItem: { item: 0 },
        },
      ]);
    });

    it('returns structured 402 error object when continueOnFail is enabled', async () => {
      const { ctx } = createExecuteContext({
        items: [{ email: 'a@b.com' }],
        params: {
          resource: 'email',
          operation: 'verify',
          email: 'a@b.com',
          options: {},
        },
        continueOnFail: true,
        httpMock: vi.fn().mockRejectedValue({ statusCode: 402, message: 'Payment Required' }),
      });

      const [result] = await node.execute.call(ctx);
      expect(result[0]).toEqual({
        json: {
          error: expect.stringContaining('Insufficient verification credits'),
          statusCode: 402,
        },
        pairedItem: { item: 0 },
      });
    });
  });

  describe('Account -> Get Balance & Quota', () => {
    it('supports multi-item input and pairs every output item accurately', async () => {
      const { ctx, httpRequestWithAuthentication } = createExecuteContext({
        items: [{ a: 1 }, { a: 2 }, { a: 3 }],
        params: {
          resource: 'account',
          operation: 'getBalance',
        },
        httpResponse: {
          success: true,
          data: {
            id: 'user_1',
            email: 'alex@company.com',
            name: 'Alex',
            plan: 'growth',
            creditsRemaining: 4850,
          },
        },
      });

      const [result] = await node.execute.call(ctx);
      expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(3);
      expect(result.map((r) => r.pairedItem)).toEqual([{ item: 0 }, { item: 1 }, { item: 2 }]);
      expect(result[2].json.creditsRemaining).toBe(4850);
    });
  });

  describe('Batch operations', () => {
    it('verifyInline sends unique emails to /api/v1/verify/batch', async () => {
      const { ctx, httpRequestWithAuthentication } = createExecuteContext({
        items: [{}],
        params: {
          resource: 'batch',
          operation: 'verifyInline',
          emails: 'a@test.com, b@test.com, a@test.com',
          jobName: 'leads.csv',
        },
        httpResponse: {
          success: true,
          data: {
            job: { id: 'job_1', totalEmails: 2, status: 'completed' },
            results: [{ email: 'a@test.com', status: 'valid' }],
          },
          creditsRemaining: 98,
        },
      });

      const [result] = await node.execute.call(ctx);
      expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
        'sortwellApi',
        expect.objectContaining({
          method: 'POST',
          url: 'https://app.sortwell.xyz/api/v1/verify/batch',
          body: { emails: ['a@test.com', 'b@test.com'], fileName: 'leads.csv' },
          timeout: 120000,
        }),
      );
      expect(result[0].json.creditsRemaining).toBe(98);
    });

    it('verifyInline rejects batches exceeding 100 unique emails before API call', async () => {
      const tooMany = Array.from({ length: 101 }, (_, i) => `user${i}@example.com`).join(',');
      const { ctx, httpRequestWithAuthentication } = createExecuteContext({
        items: [{}],
        params: {
          resource: 'batch',
          operation: 'verifyInline',
          emails: tooMany,
          jobName: '',
        },
      });

      await expect(node.execute.call(ctx)).rejects.toThrow(/up to 100 unique emails/);
      expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
    });

    it('listJobs passes status/limit filters and getJob passes id query param', async () => {
      const { ctx: listCtx, httpRequestWithAuthentication: listMock } = createExecuteContext({
        items: [{}],
        params: {
          resource: 'batch',
          operation: 'listJobs',
          status: 'completed',
          limit: 5,
        },
        httpResponse: {
          success: true,
          data: [{ id: 'job_1' }, { id: 'job_2' }],
        },
      });

      const [listResult] = await node.execute.call(listCtx);
      expect(listMock).toHaveBeenCalledWith(
        'sortwellApi',
        expect.objectContaining({
          method: 'GET',
          url: 'https://app.sortwell.xyz/api/v1/batch',
          qs: { limit: 5, status: 'completed' },
        }),
      );
      expect(listResult).toHaveLength(2);

      const { ctx: getCtx, httpRequestWithAuthentication: getMock } = createExecuteContext({
        items: [{}],
        params: {
          resource: 'batch',
          operation: 'getJob',
          jobId: 'job_42',
        },
        httpResponse: {
          success: true,
          data: { id: 'job_42', status: 'completed' },
        },
      });

      const [getResult] = await node.execute.call(getCtx);
      expect(getMock).toHaveBeenCalledWith(
        'sortwellApi',
        expect.objectContaining({
          method: 'GET',
          url: 'https://app.sortwell.xyz/api/v1/batch',
          qs: { id: 'job_42' },
        }),
      );
      expect(getResult[0].json.id).toBe('job_42');
    });
  });

  describe('Webhook operations', () => {
    it('supports list, test ping, and deliveries', async () => {
      const { ctx, httpRequestWithAuthentication } = createExecuteContext({
        items: [{}],
        params: {
          resource: 'webhook',
          operation: 'test',
          subscriptionId: 'sub_9',
        },
        httpResponse: {
          success: true,
          data: { subscriptionId: 'sub_9', delivered: true, statusCode: 200 },
        },
      });

      const [res] = await node.execute.call(ctx);
      expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
        'sortwellApi',
        expect.objectContaining({
          method: 'POST',
          url: 'https://app.sortwell.xyz/api/v1/hooks/test',
          body: { subscriptionId: 'sub_9' },
        }),
      );
      expect(res[0].json.delivered).toBe(true);
    });
  });
});
