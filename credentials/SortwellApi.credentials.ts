import type {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
} from 'n8n-workflow';

export class SortwellApi implements ICredentialType {
  name = 'sortwellApi';

  displayName = 'Sortwell API';

  icon = 'file:../nodes/Sortwell/sortwell.svg' as const;

  documentationUrl = 'https://www.sortwell.xyz/docs/integrations#n8n';

  properties: INodeProperties[] = [
    {
      displayName: 'API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      required: true,
      placeholder: 'sw_live_...',
      description:
        'Obtain a scoped API key (sw_live_...) from https://app.sortwell.xyz/developers (ensure required scopes such as account:read, verify:write, batches:read, batches:write, webhooks:read, and webhooks:write are enabled).',
    },
    {
      displayName: 'Base URL',
      name: 'baseUrl',
      type: 'string',
      default: 'https://app.sortwell.xyz',
      placeholder: 'https://app.sortwell.xyz',
      description: 'Override base URL for custom domains, staging, or local testing',
    },
  ];

  authenticate: IAuthenticateGeneric = {
    type: 'generic',
    properties: {
      headers: {
        'x-api-key': '={{$credentials.apiKey}}',
      },
    },
  };

  test: ICredentialTestRequest = {
    request: {
      baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
      url: '/api/v1/account',
      method: 'GET',
    },
  };
}
