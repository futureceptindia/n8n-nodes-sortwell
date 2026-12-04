import { createHmac } from 'crypto';
import { describe, expect, it, vi } from 'vitest';
import { SortwellTrigger } from '../nodes/Sortwell/SortwellTrigger.node';

describe('SortwellTrigger Node', () => {
  const trigger = new SortwellTrigger();

  function createHookContext(options: {
    event?: string;
    webhookUrl?: string;
    staticData?: Record<string, any>;
    httpMock?: ReturnType<typeof vi.fn>;
  }) {
    const staticData = options.staticData ?? {};
    const httpRequestWithAuthentication = options.httpMock ?? vi.fn();

    const ctx: any = {
      getNodeWebhookUrl: vi.fn().mockReturnValue(options.webhookUrl ?? 'https://n8n.example.com/webhook/abc'),
      getWorkflowStaticData: vi.fn().mockReturnValue(staticData),
      getNodeParameter: vi.fn().mockReturnValue(options.event ?? 'batch.completed'),
      getCredentials: vi.fn().mockResolvedValue({
        apiKey: 'sw_live_test',
        baseUrl: 'https://app.sortwell.xyz',
      }),
      getNode: vi.fn().mockReturnValue({ name: 'Sortwell Trigger' }),
      helpers: { httpRequestWithAuthentication },
    };

    return { ctx, staticData, httpRequestWithAuthentication };
  }

  it('creates webhook subscription and stores webhookId & webhookSecret in static data', async () => {
    const { ctx, staticData, httpRequestWithAuthentication } = createHookContext({
      httpMock: vi.fn().mockResolvedValue({
        success: true,
        data: { id: 'sub_123', secret: 'whsec_abc' },
      }),
    });

    const created = await trigger.webhookMethods.default.create.call(ctx);

    expect(created).toBe(true);
    expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
      'sortwellApi',
      expect.objectContaining({
        method: 'POST',
        url: 'https://app.sortwell.xyz/api/v1/hooks/subscribe',
        body: {
          targetUrl: 'https://n8n.example.com/webhook/abc',
          event: 'batch.completed',
          clientType: 'n8n',
        },
      }),
    );
    expect(staticData.webhookId).toBe('sub_123');
    expect(staticData.webhookSecret).toBe('whsec_abc');
  });

  it('checkExists detects matching active subscription', async () => {
    const { ctx, staticData } = createHookContext({
      httpMock: vi.fn().mockResolvedValue({
        success: true,
        data: [
          {
            id: 'sub_999',
            targetUrl: 'https://n8n.example.com/webhook/abc',
            events: ['batch.completed'],
            isActive: true,
          },
        ],
      }),
    });

    const exists = await trigger.webhookMethods.default.checkExists.call(ctx);
    expect(exists).toBe(true);
    expect(staticData.webhookId).toBe('sub_999');
  });

  it('delete unsubscribes and clears static data', async () => {
    const { ctx, staticData, httpRequestWithAuthentication } = createHookContext({
      staticData: { webhookId: 'sub_123', webhookSecret: 'whsec_abc' },
      httpMock: vi.fn().mockResolvedValue({ success: true }),
    });

    const deleted = await trigger.webhookMethods.default.delete.call(ctx);
    expect(deleted).toBe(true);
    expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
      'sortwellApi',
      expect.objectContaining({
        method: 'DELETE',
        url: 'https://app.sortwell.xyz/api/v1/hooks/unsubscribe',
        qs: { id: 'sub_123' },
      }),
    );
    expect(staticData.webhookId).toBeUndefined();
    expect(staticData.webhookSecret).toBeUndefined();
  });

  it('verifies X-Sortwell-Signature HMAC-SHA256 and flattens event payload', async () => {
    const secret = 'whsec_test_trigger';
    const body = {
      id: 'evt_101',
      event: 'batch.completed',
      timestamp: '2026-12-04T10:00:00.000Z',
      data: {
        fileName: 'leads.csv',
        totalEmails: 100,
        validCount: 92,
      },
    };
    const rawBody = JSON.stringify(body);
    const sig = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');

    const resMock = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };

    const webhookCtx: any = {
      getHeaderData: vi.fn().mockReturnValue({ 'x-sortwell-signature': sig }),
      getBodyData: vi.fn().mockReturnValue(body),
      getNodeParameter: vi.fn().mockReturnValue(true),
      getWorkflowStaticData: vi.fn().mockReturnValue({ webhookSecret: secret }),
      getRequestObject: vi.fn().mockReturnValue({ rawBody }),
      getResponseObject: vi.fn().mockReturnValue(resMock),
      helpers: {
        returnJsonArray: vi.fn((items: any[]) => items.map((json) => ({ json }))),
      },
    };

    const output = await trigger.webhook.call(webhookCtx);
    expect(output.workflowData?.[0][0].json).toEqual({
      event: 'batch.completed',
      id: 'evt_101',
      timestamp: '2026-12-04T10:00:00.000Z',
      fileName: 'leads.csv',
      totalEmails: 100,
      validCount: 92,
    });

    // Now test invalid signature rejection
    webhookCtx.getHeaderData.mockReturnValue({ 'x-sortwell-signature': 'invalid_sig' });
    const rejected = await trigger.webhook.call(webhookCtx);
    expect(rejected).toEqual({ noWebhookResponse: true });
    expect(resMock.status).toHaveBeenCalledWith(401);
  });
});
