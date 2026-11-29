import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'prisma/migrations'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-console': 'warn',
    },
  },
  { files: ['**/*.spec.ts', 'test/**/*.ts', 'prisma/seed.ts'], rules: { '@typescript-eslint/no-explicit-any': 'off', 'no-console': 'off' } },
);
