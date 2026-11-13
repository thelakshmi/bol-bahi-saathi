// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  nitro: {
    // Deployment target for the Nitro server build.
    //
    // - On Vercel (VERCEL=1 is set during the build) the `vercel` preset is used, which
    //   emits .vercel/output in the Build Output API v3 format that Vercel Functions run.
    // - Locally the `node-server` preset is used so the production bundle can be previewed
    //   with `node .output/server/index.mjs`.
    // - Inside a Lovable sandbox build the config package forces `cloudflare-module`
    //   itself, so the Lovable preview keeps deploying to Cloudflare Workers.
    // Override any of this with NITRO_PRESET=<preset> npx vite build.
    preset: process.env["NITRO_PRESET"] ?? (process.env["VERCEL"] ? "vercel" : "node-server"),
  },
});
