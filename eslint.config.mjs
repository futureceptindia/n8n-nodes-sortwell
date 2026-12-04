import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import communityNodesPlugin from '@n8n/eslint-plugin-community-nodes';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  communityNodesPlugin.configs.recommended,
  {
    ignores: ['dist/**', 'node_modules/**', 'scripts/**', 'test/**', 'eslint.config.mjs'],
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
);
