import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
var precacheManifest = {
    name: "chargeboost-precache-manifest",
    generateBundle: function (_options, bundle) {
        var assets = Object.keys(bundle)
            .filter(function (file) { return /\.(js|css)$/.test(file); })
            .map(function (file) { return "/".concat(file); });
        this.emitFile({
            type: "asset",
            fileName: "precache-manifest.json",
            source: JSON.stringify({ assets: assets }),
        });
    },
};
export default defineConfig({
    plugins: [react(), precacheManifest],
});
