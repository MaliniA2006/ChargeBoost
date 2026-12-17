import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const precacheManifest: Plugin = {
  name: "chargeboost-precache-manifest",
  generateBundle(_options, bundle) {
    const assets = Object.keys(bundle)
      .filter((file) => /\.(js|css)$/.test(file))
      .map((file) => `/${file}`);
    this.emitFile({
      type: "asset",
      fileName: "precache-manifest.json",
      source: JSON.stringify({ assets }),
    });
  },
};

export default defineConfig({
  plugins: [react(), precacheManifest],
});
