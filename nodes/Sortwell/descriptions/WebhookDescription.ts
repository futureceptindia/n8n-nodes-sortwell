import type { INodeProperties } from 'n8n-workflow';

export const webhookOperations: INodeProperties[] = [
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: ['webhook'],
      },
    },
    options: [
      {
        name: 'List Subscriptions',
        value: 'list',
        description: 'List active and inactive webhook subscriptions',
        action: 'List webhook subscriptions',
      },
      {
        name: 'Send Test Ping',
        value: 'test',
        description: 'Send a live HMAC-signed test.ping event to a webhook subscription',
        action: 'Send a webhook test ping',
      },
      {
        name: 'Get Delivery Logs',
        value: 'deliveries',
        description: 'Inspect recent webhook delivery attempts and HTTP status codes',
        action: 'Get webhook delivery logs',
      },
    ],
    default: 'list',
  },
];

export const webhookFields: INodeProperties[] = [
  {
    displayName: 'Subscription ID',
    name: 'subscriptionId',
    type: 'string',
    required: true,
    default: '',
    placeholder: 'sub_01JXYZ...',
    displayOptions: {
      show: {
        resource: ['webhook'],
        operation: ['test'],
      },
    },
    description: 'The webhook subscription ID to send a test ping to',
  },
  {
    displayName: 'Subscription ID (Optional)',
    name: 'filterSubscriptionId',
    type: 'string',
    default: '',
    placeholder: 'sub_01JXYZ...',
    displayOptions: {
      show: {
        resource: ['webhook'],
        operation: ['deliveries'],
      },
    },
    description: 'Filter delivery logs to a specific webhook subscription ID',
  },
  {
    displayName: 'Limit',
    name: 'deliveryLimit',
    type: 'number',
    typeOptions: {
      minValue: 1,
      maxValue: 100,
    },
    default: 25,
    displayOptions: {
      show: {
        resource: ['webhook'],
        operation: ['deliveries'],
      },
    },
    description: 'Max number of results to return',
  },
];
