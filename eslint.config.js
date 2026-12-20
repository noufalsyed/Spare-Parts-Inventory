import ts from "typescript-eslint";
export default [
  {
    files: ["src/**/*.ts", "src/**/*.tsx", "**/*.mjs"],
    languageOptions: {
      parser: ts.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      "no-unreachable": "error",
      "no-dupe-keys": "error",
      "no-constant-condition": "error",
      "no-duplicate-case": "error",
      "no-debugger": "error",
    },
  },
];
