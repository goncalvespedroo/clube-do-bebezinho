import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import astro from "eslint-plugin-astro";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["dist/", "preview/", ".astro/", "storage/"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  ...astro.configs.recommended,
  {
    files: ["public/admin/panel.js"],
    languageOptions: { globals: { document: "readonly", window: "readonly" } },
  },
);
