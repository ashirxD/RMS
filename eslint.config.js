import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import reactPlugin from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const POS = 'apps/pos-desktop';

/**
 * Files that run with Node privileges: the Electron main process, the preload
 * script, IPC handlers, application services and every data adapter.
 */
const PRIVILEGED_GLOBS = [
  `${POS}/src/electron/**/*.ts`,
  `${POS}/src/ipc/main/**/*.ts`,
  `${POS}/src/services/**/*.service.ts`,
  `${POS}/src/repositories/**/*.ts`,
  `${POS}/src/database/**/*.ts`,
];

/** Files that run inside the sandboxed renderer. */
const RENDERER_GLOBS = [`${POS}/src/**/*.ts`, `${POS}/src/**/*.tsx`];

/** Zustand slices. A renderer subset with its own, stricter inbound rules. */
const STATE_GLOBS = [`${POS}/src/state/**/*.ts`, `${POS}/src/state/**/*.tsx`];

/**
 * Modules no renderer file may import, shared by the renderer zone and the
 * stricter state zone so the two cannot drift apart.
 */
const RENDERER_RESTRICTED_PATHS = [
  {
    name: 'electron',
    message:
      'The renderer is sandboxed and has no Electron API. Call the preload bridge through a *.client.ts service.',
  },
  {
    name: 'better-sqlite3',
    message:
      'The UI must never touch the database. Add an IPC channel and a main-process service instead.',
  },
  {
    name: 'node:fs',
    message: 'The renderer has no filesystem access. Route the operation through a service.',
  },
  {
    name: 'node:path',
    message: 'The renderer has no filesystem access. Route the operation through a service.',
  },
  {
    name: 'node:child_process',
    message: 'The renderer must never spawn processes.',
  },
];

const RENDERER_RESTRICTED_PATTERNS = [
  {
    group: ['**/electron/main/**', '@/electron/main/**'],
    message:
      'Main-process code cannot run in the renderer. Expose the capability over IPC instead.',
  },
  {
    group: ['**/electron/preload/**', '@/electron/preload/**'],
    message: 'Import the bridge through @/ipc/renderer/ipc-client, not from the preload source.',
  },
  {
    group: ['**/ipc/main/**', '@/ipc/main/**'],
    message: 'IPC handlers are main-process code. The renderer uses @/ipc/renderer.',
  },
  {
    group: ['**/repositories/**', '@/repositories/**'],
    message:
      'Repositories are a persistence concern. The UI calls a *.client.ts service, which calls a *.service.ts over IPC.',
  },
  {
    group: ['**/database/**', '@/database/**'],
    message: 'The UI must never access the database layer.',
  },
  {
    group: ['**/*.service', '**/*.service.ts'],
    message:
      'A *.service.ts runs in the main process. Use the matching *.client.ts facade instead.',
  },
];

/**
 * Zustand may only be reached from `src/state/`.
 *
 * A `create()` call inside a component or a hook is a second store registry
 * that nothing else can see, which is how "shared" state quietly becomes two
 * disagreeing copies. Slices are declared in one place and imported.
 */
const ZUSTAND_RESTRICTED_PATH = {
  name: 'zustand',
  message:
    'Shared renderer state lives in apps/pos-desktop/src/state/. Import the slice, do not create a store here.',
};

/**
 * What a slice may not reach for — the rules that keep Zustand from becoming a
 * second copy of the database.
 */
const STATE_RESTRICTED_PATTERNS = [
  {
    group: ['**/*.client', '**/*.client.ts', '@/services/**', '**/services/**'],
    message:
      'A slice holds client state only; it never calls the IPC facades and never caches what SQLite already owns. Read server data with useRemoteResource in the component that needs it.',
  },
  {
    group: [
      '**/components/**',
      '@/components/**',
      '**/pages/**',
      '@/pages/**',
      '**/layouts/**',
      '@/layouts/**',
    ],
    message: 'State must not depend on the UI that renders it. Invert: the component reads state.',
  },
  {
    group: ['**/ipc/**', '@/ipc/**'],
    message: 'A slice never touches the IPC boundary. See the rule above about client facades.',
  },
];

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/out/**',
      '**/dist/**',
      '**/release/**',
      '**/coverage/**',
      '**/*.d.ts',
    ],
  },

  /* ---------------------------------------------------------------------
   * Baseline for every TypeScript file.
   *
   * `strictTypeChecked` rather than `recommended`: the rules that need type
   * information (`no-floating-promises`, `no-misused-promises`,
   * `no-unnecessary-condition`) are precisely the ones that catch a dropped
   * await in an order-saving path. That class of bug is invisible to a
   * syntax-only linter.
   * ------------------------------------------------------------------- */
  {
    files: ['**/*.ts', '**/*.tsx'],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.strictTypeChecked,
      ...tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      /* --- Explicit contracts --------------------------------------- */
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],

      /* --- The "no any" rule, enforced from every direction ---------- */
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',

      /* --- Async correctness ----------------------------------------
       * A dropped promise in a POS silently discards an order. These are
       * errors, never warnings.
       */
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/require-await': 'error',
      '@typescript-eslint/return-await': ['error', 'in-try-catch'],

      /* --- Hygiene ---------------------------------------------------- */
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      /* `noPropertyAccessFromIndexSignature` in tsconfig.base.json *requires*
         bracket access for index-signature keys such as `process.env.FOO`.
         Without this option the two would contradict each other. */
      '@typescript-eslint/dot-notation': ['error', { allowIndexSignaturePropertyAccess: true }],
      'no-console': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-param-reassign': ['error', { props: true }],
      'prefer-const': 'error',
      'object-shorthand': ['error', 'always'],

      /* --- Magic strings ---------------------------------------------
       * Not a lintable rule in general, but the two worst offenders are:
       * IPC channels (covered by the import zones below, which force use of
       * IPC_CHANNELS) and route paths (covered by ROUTES). This catches the
       * residue.
       */
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSEnumDeclaration',
          message:
            'Use a `const` object with `as const` instead of an enum. Enums emit runtime code, break under `isolatedModules`, and are not structurally typed.',
        },
      ],
    },
  },

  /* ---------------------------------------------------------------------
   * Renderer — React rules.
   * ------------------------------------------------------------------- */
  {
    files: RENDERER_GLOBS,
    ignores: PRIVILEGED_GLOBS,
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...reactPlugin.configs.flat.recommended.rules,
      ...reactPlugin.configs.flat['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'react/jsx-no-target-blank': 'error',
      'react/no-danger': 'error',
      'react/self-closing-comp': 'error',
    },
  },

  /* ---------------------------------------------------------------------
   * ARCHITECTURAL BOUNDARY — the renderer may not reach privileged code.
   *
   * `contextIsolation` and `sandbox` already make this impossible at run
   * time. This rule moves the failure from "blank screen after packaging" to
   * "red squiggle while typing", which is where an architecture violation
   * should be discovered.
   * ------------------------------------------------------------------- */
  {
    files: RENDERER_GLOBS,
    // `src/state/**` is excluded here and given its own, stricter zone below.
    // Flat config resolves `rules` last-wins per rule name, so a file matched
    // by both blocks would silently keep only one `no-restricted-imports`
    // config — the exclusion is what makes the two sets additive rather than
    // one quietly replacing the other.
    ignores: [...PRIVILEGED_GLOBS, ...STATE_GLOBS],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [...RENDERER_RESTRICTED_PATHS, ZUSTAND_RESTRICTED_PATH],
          patterns: RENDERER_RESTRICTED_PATTERNS,
        },
      ],
    },
  },

  /* ---------------------------------------------------------------------
   * ARCHITECTURAL BOUNDARY — a Zustand slice is client state, nothing more.
   *
   * Everything the renderer may not reach, plus three rules that exist only
   * here: no IPC facades, no IPC layer, no UI. Together they are what stops
   * the store becoming a second, stale copy of SQLite — the failure mode that
   * makes a POS show a total the database disagrees with.
   *
   * This zone deliberately omits the Zustand ban itself: this is the one place
   * `create()` is allowed.
   * ------------------------------------------------------------------- */
  {
    files: STATE_GLOBS,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: RENDERER_RESTRICTED_PATHS,
          patterns: [...RENDERER_RESTRICTED_PATTERNS, ...STATE_RESTRICTED_PATTERNS],
        },
      ],
    },
  },

  /* ---------------------------------------------------------------------
   * ARCHITECTURAL BOUNDARY — privileged code may not reach the UI.
   *
   * The reverse direction matters just as much: a service that imports a
   * React component has acquired a rendering dependency and can no longer be
   * unit tested, reused by the backend, or reasoned about independently.
   * ------------------------------------------------------------------- */
  {
    files: PRIVILEGED_GLOBS,
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Main-process code must not depend on the UI framework.' },
            {
              name: 'react-dom',
              message: 'Main-process code must not depend on the UI framework.',
            },
            {
              name: 'react-router',
              message: 'Main-process code must not depend on the UI framework.',
            },
            {
              name: 'react-bootstrap',
              message: 'Main-process code must not depend on the UI framework.',
            },
          ],
          patterns: [
            {
              group: [
                '**/components/**',
                '@/components/**',
                '**/pages/**',
                '@/pages/**',
                '**/layouts/**',
                '@/layouts/**',
                '**/hooks/**',
                '@/hooks/**',
                '**/store/**',
                '@/store/**',
                '**/routes/**',
                '@/routes/**',
              ],
              message:
                'Renderer modules cannot be loaded by the main process. Move shared logic into a service or @rms/shared-utils.',
            },
            {
              group: ['**/*.client', '**/*.client.ts'],
              message:
                'A *.client.ts is a renderer facade over IPC. Main-process code calls the service directly.',
            },
            {
              group: ['**/ipc/renderer/**', '@/ipc/renderer/**'],
              message: 'That is the renderer half of the IPC layer. Use @/ipc/main.',
            },
          ],
        },
      ],
      /* The renderer's globals do not exist here. `tsconfig.node.json` already
         omits the DOM lib; this catches the same mistake in the editor before
         `pnpm typecheck` runs. */
      'no-restricted-globals': [
        'error',
        {
          name: 'window',
          message: 'There is no window in the main process.',
        },
        {
          name: 'document',
          message: 'There is no DOM in the main process.',
        },
        {
          name: 'localStorage',
          message: 'Use the settings service, backed by SQLite.',
        },
      ],
    },
  },

  /* ---------------------------------------------------------------------
   * Configuration and tooling files.
   * ------------------------------------------------------------------- */
  {
    files: ['**/*.config.ts', '**/build-plugins/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: {
      'no-console': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
    },
  },

  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
    rules: {
      'no-console': 'off',
    },
  },

  /* Prettier last: it disables every stylistic rule that would fight the
     formatter. Formatting is not a lint concern. */
  prettierConfig,
);
