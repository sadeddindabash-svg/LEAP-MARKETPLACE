import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// patch-supplier-split-files: React and the charts go in their own files. They rarely change, so suppliers keep them in the
// browser cache after a deploy and only download the portal's own (smaller) file again. Excel is loaded only when used.
function leapChunks(id) {
  if (!id.includes("node_modules")) return undefined;
  if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return "react";
  if (/[\\/]node_modules[\\/](recharts|recharts-scale|react-smooth|victory-vendor|d3-[^\\/]+|internmap|decimal\.js-light|eventemitter3|lodash|fast-equals|tiny-invariant|react-transition-group|dom-helpers|clsx|es-toolkit)[\\/]/.test(id)) return "charts";
  return undefined;
}

export default defineConfig({
  build: { rollupOptions: { output: { manualChunks: leapChunks } } },      // patch-supplier-split-files
  plugins: [react()],
})
