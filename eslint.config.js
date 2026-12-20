// Contrôle du code (npm run lint). Règles de base de ESLint, adaptées au projet :
// - les tests utilisent des fonctions de la page (page.evaluate) : pas de contrôle des noms globaux ;
// - le français contient des espaces insécables (« : », « ? ») : pas de contrôle des espaces spéciaux.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['vendor/**', 'node_modules/**', 'sw.js', 'fond/**', 'sun/**', 'test-results/**'] },
  {
    files: ['js/**/*.js', 'tools/**/*.{js,mjs}', 'tests/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node }
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-undef': 'off',
      'no-irregular-whitespace': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }]
    }
  },
  {
    files: ['js/**/*.js'],
    languageOptions: { globals: globals.browser },
    rules: { 'no-undef': 'error' }
  }
];
