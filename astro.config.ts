import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { site } from "./src/config/site.ts";

if (site.url.includes("example.com")) {
  console.warn("[site] Set the real domain in src/config/site.ts before delivery.");
}

export default defineConfig({
  site: site.url,
  build: { inlineStylesheets: "always" },
  vite: { plugins: [tailwindcss()] },
});
