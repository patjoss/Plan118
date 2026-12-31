import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

const regeln = {
  'no-unused-vars': [
    'error',
    {
      args: 'after-used',
      caughtErrors: 'none',
      ignoreRestSiblings: true,
      varsIgnorePattern: '^_',
      argsIgnorePattern: '^_',
      destructuredArrayIgnorePattern: '^_'
    }
  ],
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-control-regex': 'off', // Dateinamen und XML dürfen keine Steuerzeichen enthalten, darum suchen wir danach
  'no-self-compare': 'error',
  'no-unreachable-loop': 'error',
  'no-template-curly-in-string': 'error',
  'no-var': 'error',
  'prefer-const': ['error', { destructuring: 'all' }],
  eqeqeq: ['error', 'always', { null: 'ignore' }],
  'array-callback-return': 'error'
};
// Bibliotheken, die die Seiten als eigene Skripte laden (bauen.js, FREMD)
const bibliotheken = {
  maplibregl: 'readonly',
  proj4: 'readonly',
  PDFLib: 'readonly',
  initSqlJs: 'readonly',
  fflate: 'readonly',
  qrcode: 'readonly'
};

export default [
  { ignores: ['web/', 'desktop/fremd/', 'ausgabe/', 'test/ausgabe/'] },
  js.configs.recommended,
  prettier,
  { rules: regeln },
  {
    files: ['src/**/*.js'],
    ignores: ['src/online/**'],
    languageOptions: { sourceType: 'module', globals: { ...globals.browser, ...bibliotheken } }
  },
  // Läuft ohne Zusammenbau auf dem Webserver
  {
    files: ['src/online/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {
        ...globals.browser,
        maplibregl: 'readonly',
        qrcode: 'readonly',
        Blatt: 'readonly',
        Offline: 'readonly',
        AvFarbig: 'readonly',
        Planquadrat: 'readonly'
      }
    }
  },
  { files: ['src/online/sw.js'], languageOptions: { globals: globals.serviceworker } },
  {
    files: ['desktop/**/*.js', 'bau/*.js', 'test/**/*.js', 'docs/*.js', '*.js'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node }
  },
  // Diese Tests führen Code im Fenster des Programms aus und benutzen dort dessen Funktionen
  {
    files: ['test/oberflaeche/*.js', 'docs/*.js'],
    languageOptions: { globals: globals.browser },
    rules: { 'no-undef': 'off' }
  }
];
