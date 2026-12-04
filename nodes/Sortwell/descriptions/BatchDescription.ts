import type { INodeProperties } from 'n8n-workflow';

export const batchOperations: INodeProperties[] = [
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: ['batch'],
      },
    },
    options: [
      {
        name: 'Verify Inline Batch',
        value: 'verifyInline',
        description: 'Verify up to 100 unique email addresses in a single synchronous API call',
        action: 'Verify an inline batch of emails',
      },
      {
        name: 'List Jobs',
        value: 'listJobs',
        description: 'List recent bulk verification jobs for your account',
        action: 'List batch jobs',
      },
      {
        name: 'Get Job',
        value: 'getJob',
        description: 'Retrieve status and counts for a specific bulk verification job',
        action: 'Get a batch job',
      },
    ],
    default: 'verifyInline',
  },
];

export const batchFields: INodeProperties[] = [
  {
    displayName: 'Emails',
    name: 'emails',
    type: 'string',
    required: true,
    default: '',
    placeholder: 'alice@company.com, bob@company.com',
    displayOptions: {
      show: {
        resource: ['batch'],
        operation: ['verifyInline'],
      },
    },
    hint: 'Provide a comma/newline-separated list or a JSON array of up to 100 unique emails',
    description: 'Email addresses to verify (1 to 100 unique addresses per call)',
  },
  {
    displayName: 'Job Name',
    name: 'jobName',
    type: 'string',
    default: '',
    placeholder: 'n8n-leads-batch.csv',
    displayOptions: {
      show: {
        resource: ['batch'],
        operation: ['verifyInline'],
      },
    },
    description: 'Optional display name for this batch verification job',
  },
  {
    displayName: 'Job ID',
    name: 'jobId',
    type: 'string',
    required: true,
    default: '',
    placeholder: 'job_01JXYZ...',
    displayOptions: {
      show: {
        resource: ['batch'],
        operation: ['getJob'],
      },
    },
    description: 'The ID of the bulk verification job to retrieve',
  },
  {
    displayName: 'Status Filter',
    name: 'status',
    type: 'options',
    default: 'all',
    displayOptions: {
      show: {
        resource: ['batch'],
        operation: ['listJobs'],
      },
    },
    options: [
      { name: 'All', value: 'all' },
      { name: 'Completed', value: 'completed' },
      { name: 'Failed', value: 'failed' },
      { name: 'Pending', value: 'pending' },
      { name: 'Processing', value: 'processing' },
      { name: 'Uploaded', value: 'uploaded' },
      { name: 'Uploading', value: 'uploading' },
    ],
    description: 'Filter batch jobs by processing status',
  },
  {
    displayName: 'Limit',
    name: 'limit',
    type: 'number',
    typeOptions: {
      minValue: 1,
      maxValue: 50,
    },
    default: 10,
    displayOptions: {
      show: {
        resource: ['batch'],
        operation: ['listJobs'],
      },
    },
    description: 'Max number of results to return',
  },
];
