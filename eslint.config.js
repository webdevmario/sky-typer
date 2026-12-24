// Oxlint checks the code. ESLint is only here for the Svelte templates, which Oxlint can't read yet.
import svelte from "eslint-plugin-svelte";
import ts from "typescript-eslint";

export default [
  { ignores: ["dist/", "node_modules/", ".claude/"] },
  ...svelte.configs["flat/recommended"],
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: { parserOptions: { parser: ts.parser } },
  },
];
