import type { INodeProperties } from 'n8n-workflow';

export const emailOperations: INodeProperties[] = [
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: ['email'],
      },
    },
    options: [
      {
        name: 'Verify',
        value: 'verify',
        description:
          'Verify a single email address in real time with SMTP, MX, syntax, disposable, and deliverability checks',
        action: 'Verify an email',
      },
    ],
    default: 'verify',
  },
];

export const emailFields: INodeProperties[] = [
  {
    displayName: 'Email',
    name: 'email',
    type: 'string',
    placeholder: 'name@company.com',
    required: true,
    default: '',
    displayOptions: {
      show: {
        resource: ['email'],
        operation: ['verify'],
      },
    },
    hint: 'Supports expressions such as {{ $json.email }}',
    description: 'The email address to verify in real time',
  },
  {
    displayName: 'Additional Options',
    name: 'options',
    type: 'collection',
    placeholder: 'Add Option',
    default: {},
    displayOptions: {
      show: {
        resource: ['email'],
        operation: ['verify'],
      },
    },
    options: [
      {
        displayName: 'Simplify Output',
        name: 'simplify',
        type: 'boolean',
        default: false,
        description:
          'Whether to return a simplified output with key deliverability fields (ID, email, status, subStatus, score, isSafeToSend, reason, creditsRemaining)',
      },
      {
        displayName: 'Timeout (Ms)',
        name: 'timeoutMs',
        type: 'number',
        typeOptions: {
          minValue: 5000,
          maxValue: 120000,
        },
        default: 35000,
        description: 'HTTP request timeout in milliseconds (default 35000ms)',
      },
    ],
  },
];
