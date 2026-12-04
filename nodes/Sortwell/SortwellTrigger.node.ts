import { NodeConnectionTypes } from 'n8n-workflow';
import type {
  IDataObject,
  IHookFunctions,
  INodeType,
  INodeTypeDescription,
  IWebhookFunctions,
  IWebhookResponseData,
} from 'n8n-workflow';
import { sortwellApiRequest, verifySortwellWebhookSignature } from './GenericFunctions';

export class SortwellTrigger implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Sortwell Trigger',
    name: 'sortwellTrigger',
    icon: {
      light: 'file:sortwell.svg',
      dark: 'file:sortwell.svg',
    },
    group: ['trigger'],
    version: 1,
    subtitle: '={{$parameter["event"]}}',
    description:
      'Starts a workflow when Sortwell dispatches batch.completed, credits.low, or verification.single webhook events',
    defaults: {
      name: 'Sortwell Trigger',
    },
    inputs: [],
    outputs: [NodeConnectionTypes.Main],
    credentials: [
      {
        name: 'sortwellApi',
        required: true,
      },
    ],
    webhooks: [
      {
        name: 'default',
        httpMethod: 'POST',
        responseMode: 'onReceived',
        path: 'webhook',
      },
    ],
    properties: [
      {
        displayName: 'Event',
        name: 'event',
        type: 'options',
        noDataExpression: true,
        required: true,
        default: 'batch.completed',
        options: [
          {
            name: 'Batch Verification Completed',
            value: 'batch.completed',
            description: 'Triggers when a bulk email verification job completes',
          },
          {
            name: 'Credits Running Low',
            value: 'credits.low',
            description: 'Triggers when remaining verification credits drop below 100',
          },
          {
            name: 'Single Email Verified',
            value: 'verification.single',
            description: 'Triggers whenever a single email verification completes via API or app',
          },
          {
            name: 'All Events',
            value: '*',
            description: 'Triggers on all Sortwell webhook events',
          },
        ],
        description: 'The Sortwell event to listen for',
      },
      {
        displayName: 'Verify Signature',
        name: 'verifySignature',
        type: 'boolean',
        default: true,
        description:
          'Whether to verify the X-Sortwell-Signature HMAC-SHA256 header against the subscription secret',
      },
    ],
  };

  webhookMethods = {
    default: {
      async checkExists(this: IHookFunctions): Promise<boolean> {
        const webhookUrl = this.getNodeWebhookUrl('default');
        const staticData = this.getWorkflowStaticData('node');
        const event = this.getNodeParameter('event') as string;

        const response = await sortwellApiRequest.call(this, 'GET', '/api/v1/hooks');
        const subscriptions = Array.isArray(response?.data)
          ? (response.data as Array<{
              id: string;
              targetUrl: string;
              events: string[];
              isActive: boolean;
            }>)
          : [];

        const existing = subscriptions.find((sub) => {
          if (!sub.isActive) return false;
          if (staticData.webhookId && sub.id === staticData.webhookId) {
            return true;
          }
          return (
            sub.targetUrl === webhookUrl &&
            Array.isArray(sub.events) &&
            sub.events.includes(event)
          );
        });

        if (existing) {
          staticData.webhookId = existing.id;
          return true;
        }

        return false;
      },

      async create(this: IHookFunctions): Promise<boolean> {
        const webhookUrl = this.getNodeWebhookUrl('default');
        const event = this.getNodeParameter('event') as string;
        const staticData = this.getWorkflowStaticData('node');

        const response = await sortwellApiRequest.call(this, 'POST', '/api/v1/hooks/subscribe', {
          targetUrl: webhookUrl,
          event,
          clientType: 'n8n',
        });

        const data = (response?.data || response) as IDataObject;
        if (!data?.id) {
          return false;
        }

        staticData.webhookId = data.id;
        if (typeof data.secret === 'string') {
          staticData.webhookSecret = data.secret;
        }

        return true;
      },

      async delete(this: IHookFunctions): Promise<boolean> {
        const staticData = this.getWorkflowStaticData('node');
        const webhookId = staticData.webhookId as string | undefined;

        if (webhookId) {
          try {
            await sortwellApiRequest.call(
              this,
              'DELETE',
              '/api/v1/hooks/unsubscribe',
              undefined,
              { id: webhookId },
            );
          } catch (error) {
            const err = error as { httpCode?: string | number; statusCode?: number };
            const status = Number(err.httpCode || err.statusCode);
            if (status !== 404) {
              return false;
            }
          }
        }

        delete staticData.webhookId;
        delete staticData.webhookSecret;
        return true;
      },
    },
  };

  async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
    const headers = this.getHeaderData();
    const bodyData = this.getBodyData();
    const verifySignature = this.getNodeParameter('verifySignature', true) as boolean;
    const staticData = this.getWorkflowStaticData('node');

    if (
      verifySignature &&
      typeof staticData.webhookSecret === 'string' &&
      staticData.webhookSecret.length > 0
    ) {
      const req = this.getRequestObject() as { rawBody?: Buffer | string };
      const rawBody =
        typeof req?.rawBody === 'string'
          ? req.rawBody
          : Buffer.isBuffer(req?.rawBody)
            ? req.rawBody.toString('utf8')
            : JSON.stringify(bodyData);

      const signatureHeader = String(headers['x-sortwell-signature'] || '');
      const isValid = verifySortwellWebhookSignature(
        rawBody,
        signatureHeader,
        staticData.webhookSecret,
      );

      if (!isValid) {
        const res = this.getResponseObject();
        if (res && typeof res.status === 'function') {
          res.status(401).json({ error: 'Invalid Sortwell webhook signature' });
        }
        return {
          noWebhookResponse: true,
        };
      }
    }

    const eventData =
      bodyData.data && typeof bodyData.data === 'object' ? (bodyData.data as IDataObject) : {};

    const normalizedPayload: IDataObject = {
      event: bodyData.event || headers['x-sortwell-event'] || 'unknown',
      id: bodyData.id || headers['x-sortwell-delivery-id'] || '',
      timestamp:
        bodyData.timestamp || headers['x-sortwell-timestamp'] || new Date().toISOString(),
      ...eventData,
    };

    return {
      workflowData: [this.helpers.returnJsonArray([normalizedPayload])],
    };
  }
}
