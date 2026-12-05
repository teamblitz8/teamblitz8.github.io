import js from "@eslint/js";
import globals from "globals";
import { defineConfig } from "eslint/config";
import stylistic from '@stylistic/eslint-plugin';

export default defineConfig([
  { files: ["**/*.{js,mjs,cjs}"], plugins: { js }, extends: ["js/recommended"], languageOptions: { globals: { ...globals.browser, Buffer: "readonly" } } },
  { files: ["**/*.js"], languageOptions: { sourceType: "commonjs" } },
  { plugins: { '@stylistic': stylistic }, rules: { '@stylistic/semi': ['error', 'always'] } },
]);
