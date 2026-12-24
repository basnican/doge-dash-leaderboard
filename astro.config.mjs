import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

// Do not set `base` or `build.assetsPrefix`. Webflow Cloud injects the mount
// path at build time and overwrites any committed values.
export default defineConfig({
  output: "server",
  adapter: cloudflare({
    imageService: "passthrough",
  }),
  security: {
    checkOrigin: false,
  },
});
