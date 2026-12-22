import js from "@eslint/js";
import security from "eslint-plugin-security";

// GAP-29: lint tooling. Modest rules that keep the existing style while
// catching real mistakes (unused variables, unreachable code, redeclared
// bindings). Generated Prisma client output is excluded.
// GAP-31 (I-05): the security plugin runs at warn level — new insecure
// patterns surface in CI without blocking on legacy noise.
export default [
  {
    ignores: [
      "backend/generated/**",
      "node_modules/**",
      "pgtest/**",
      "storage/**",
      "database-backups/**",
      "backups/**",
      "_to_delete/**"
    ]
  },
  js.configs.recommended,
  {
    plugins: {
      security
    },
    rules: {
      ...security.configs.recommended.rules
    }
  },
  {
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: {
        console: "readonly",
        process: "readonly",
        fetch: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
        AbortController: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        structuredClone: "readonly",
        crypto: "readonly",
        Buffer: "readonly",
        FormData: "readonly",
        Blob: "readonly",
        TextDecoder: "readonly",
        AbortSignal: "readonly"
      }
    },
    rules: {
      "no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrors: "none"
        }
      ],
      "no-constant-condition": ["error", { checkLoops: false }]
    }
  },
  {
    files: ["frontend/**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        window: "readonly",
        document: "readonly",
        localStorage: "readonly",
        console: "readonly",
        fetch: "readonly",
        URLSearchParams: "readonly",
        CustomEvent: "readonly",
        FormData: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        history: "readonly",
        location: "readonly",
        navigator: "readonly",
        NodeFilter: "readonly",
        bootstrap: "readonly",
        MutationObserver: "readonly",
        Node: "readonly",
        performance: "readonly",
        requestAnimationFrame: "readonly",
        IntersectionObserver: "readonly",
        EventSource: "readonly"
      }
    }
  }
];
