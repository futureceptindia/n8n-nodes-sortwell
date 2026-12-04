import {
  NodeApiError,
  NodeConnectionTypes,
  NodeOperationError,
} from 'n8n-workflow';
import type {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  JsonObject,
} from 'n8n-workflow';
import { emailFields, emailOperations } from './descriptions/EmailDescription';
import { accountFields, accountOperations } from './descriptions/AccountDescription';
import { batchFields, batchOperations } from './descriptions/BatchDescription';
import { webhookFields, webhookOperations } from './descriptions/WebhookDescription';
import {
  mapSortwellHttpError,
  parseBatchEmailsInput,
  sortwellApiRequest,
} from './GenericFunctions';

export class Sortwell implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Sortwell',
    name: 'sortwell',
    icon: {
      light: 'file:sortwell.svg',
      dark: 'file:sortwell.svg',
    },
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
    description: 'Verify emails, run inline batches, and monitor credits in real time with Sortwell',
    defaults: {
      name: 'Sortwell',
    },
    usableAsTool: true,
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    credentials: [
      {
        name: 'sortwellApi',
        required: true,
      },
    ],
    properties: [
      {
        displayName: 'Resource',
        name: 'resource',
        type: 'options',
        noDataExpression: true,
        options: [
          {
            name: 'Email',
            value: 'email',
          },
          {
            name: 'Batch',
            value: 'batch',
          },
          {
            name: 'Account',
            value: 'account',
          },
          {
            name: 'Webhook',
            value: 'webhook',
          },
        ],
        default: 'email',
      },
      ...emailOperations,
      ...emailFields,
      ...batchOperations,
      ...batchFields,
      ...accountOperations,
      ...accountFields,
      ...webhookOperations,
      ...webhookFields,
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];

    let cachedAccountResponse: IDataObject | null = null;

    for (let i = 0; i < items.length; i++) {
      try {
        const resource = this.getNodeParameter('resource', i) as string;
        const operation = this.getNodeParameter('operation', i) as string;

        if (resource === 'account' && operation === 'getBalance') {
          if (!cachedAccountResponse) {
            const response = await sortwellApiRequest.call(this, 'GET', '/api/v1/account');
            cachedAccountResponse =
              response && response.success && response.data
                ? (response.data as IDataObject)
                : (response as IDataObject);
          }

          returnData.push({
            json: cachedAccountResponse,
            pairedItem: { item: i },
          });
          continue;
        }

        if (resource === 'email' && operation === 'verify') {
          const email = this.getNodeParameter('email', i) as string;
          const options = this.getNodeParameter('options', i, {}) as {
            simplify?: boolean;
            timeoutMs?: number;
          };

          if (!email || typeof email !== 'string' || !email.includes('@')) {
            throw new NodeOperationError(
              this.getNode(),
              `Invalid email address provided for item ${i}: "${email}". An email containing "@" is required.`,
              { itemIndex: i },
            );
          }

          const timeoutMs =
            typeof options.timeoutMs === 'number' && options.timeoutMs >= 5000
              ? options.timeoutMs
              : 35000;

          const response = await sortwellApiRequest.call(
            this,
            'POST',
            '/api/v1/verify',
            { email: email.trim() },
            undefined,
            timeoutMs,
          );

          const data =
            response && response.success && response.data
              ? (response.data as IDataObject)
              : (response as IDataObject);

          if (options.simplify) {
            returnData.push({
              json: {
                id: data.id,
                email: data.email,
                status: data.status,
                subStatus: data.subStatus ?? data.sub_status ?? null,
                score: data.score,
                isSafeToSend: data.isSafeToSend,
                reason: data.reason ?? null,
                creditsRemaining: response?.creditsRemaining ?? data.creditsRemaining,
              },
              pairedItem: { item: i },
            });
          } else {
            returnData.push({
              json: {
                ...data,
                ...(response?.creditsRemaining !== undefined
                  ? { creditsRemaining: response.creditsRemaining }
                  : {}),
              },
              pairedItem: { item: i },
            });
          }
          continue;
        }

        if (resource === 'batch') {
          if (operation === 'verifyInline') {
            const rawEmails = this.getNodeParameter('emails', i);
            const jobName = (this.getNodeParameter('jobName', i, '') as string).trim();
            const parsedEmails = parseBatchEmailsInput(rawEmails).filter((e) => e.includes('@'));

            if (parsedEmails.length === 0) {
              throw new NodeOperationError(
                this.getNode(),
                'At least 1 valid email address containing "@" is required for inline batch verification.',
                { itemIndex: i },
              );
            }

            if (parsedEmails.length > 100) {
              throw new NodeOperationError(
                this.getNode(),
                `Inline batch verification supports up to 100 unique emails per call (received ${parsedEmails.length}).`,
                { itemIndex: i },
              );
            }

            const body: IDataObject = {
              emails: parsedEmails,
              ...(jobName ? { fileName: jobName } : {}),
            };

            const response = await sortwellApiRequest.call(
              this,
              'POST',
              '/api/v1/verify/batch',
              body,
              undefined,
              120000,
            );

            const data =
              response && response.success && response.data
                ? (response.data as IDataObject)
                : (response as IDataObject);

            returnData.push({
              json: {
                ...data,
                ...(response?.creditsRemaining !== undefined
                  ? { creditsRemaining: response.creditsRemaining }
                  : {}),
              },
              pairedItem: { item: i },
            });
            continue;
          }

          if (operation === 'listJobs') {
            const status = this.getNodeParameter('status', i, 'all') as string;
            const limit = this.getNodeParameter('limit', i, 10) as number;
            const qs: IDataObject = { limit };
            if (status && status !== 'all') {
              qs.status = status;
            }

            const response = await sortwellApiRequest.call(this, 'GET', '/api/v1/batch', undefined, qs);
            const jobs = Array.isArray(response?.data) ? (response.data as IDataObject[]) : [];
            for (const job of jobs) {
              returnData.push({
                json: job,
                pairedItem: { item: i },
              });
            }
            continue;
          }

          if (operation === 'getJob') {
            const jobId = (this.getNodeParameter('jobId', i) as string).trim();
            if (!jobId) {
              throw new NodeOperationError(this.getNode(), 'Job ID is required.', { itemIndex: i });
            }

            const response = await sortwellApiRequest.call(
              this,
              'GET',
              '/api/v1/batch',
              undefined,
              { id: jobId },
            );

            const data =
              response && response.success && response.data
                ? (response.data as IDataObject)
                : (response as IDataObject);

            returnData.push({
              json: data,
              pairedItem: { item: i },
            });
            continue;
          }
        }

        if (resource === 'webhook') {
          if (operation === 'list') {
            const response = await sortwellApiRequest.call(this, 'GET', '/api/v1/hooks');
            const hooks = Array.isArray(response?.data) ? (response.data as IDataObject[]) : [];
            for (const hook of hooks) {
              returnData.push({
                json: hook,
                pairedItem: { item: i },
              });
            }
            continue;
          }

          if (operation === 'test') {
            const subscriptionId = (this.getNodeParameter('subscriptionId', i) as string).trim();
            if (!subscriptionId) {
              throw new NodeOperationError(this.getNode(), 'Subscription ID is required.', {
                itemIndex: i,
              });
            }

            const response = await sortwellApiRequest.call(this, 'POST', '/api/v1/hooks/test', {
              subscriptionId,
            });

            const data =
              response && response.data
                ? (response.data as IDataObject)
                : (response as IDataObject);

            returnData.push({
              json: data,
              pairedItem: { item: i },
            });
            continue;
          }

          if (operation === 'deliveries') {
            const subscriptionId = (
              this.getNodeParameter('filterSubscriptionId', i, '') as string
            ).trim();
            const limit = this.getNodeParameter('deliveryLimit', i, 25) as number;
            const qs: IDataObject = { limit };
            if (subscriptionId) {
              qs.subscriptionId = subscriptionId;
            }

            const response = await sortwellApiRequest.call(
              this,
              'GET',
              '/api/v1/hooks/deliveries',
              undefined,
              qs,
            );
            const deliveries = Array.isArray(response?.data)
              ? (response.data as IDataObject[])
              : [];
            for (const delivery of deliveries) {
              returnData.push({
                json: delivery,
                pairedItem: { item: i },
              });
            }
            continue;
          }
        }

        throw new NodeOperationError(
          this.getNode(),
          `Unsupported resource/operation: ${resource}/${operation}`,
          { itemIndex: i },
        );
      } catch (error) {
        if (this.continueOnFail()) {
          const mapped = mapSortwellHttpError(error);
          returnData.push({
            json: {
              error: error instanceof NodeOperationError ? error.message : mapped.message,
              statusCode: error instanceof NodeOperationError ? 400 : mapped.statusCode,
            },
            pairedItem: { item: i },
          });
          continue;
        }
        if (error instanceof NodeOperationError) {
          throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
        }
        if (error instanceof NodeApiError) {
          throw new NodeApiError(this.getNode(), error as unknown as JsonObject, {
            message: error.message,
            httpCode: error.httpCode ?? undefined,
          });
        }
        throw new NodeApiError(this.getNode(), error as JsonObject);
      }
    }

    return [returnData];
  }
}
