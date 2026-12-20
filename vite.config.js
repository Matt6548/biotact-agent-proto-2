import { defineConfig } from "vite";

const isolationHeaders={
  "Cross-Origin-Opener-Policy":"same-origin",
  "Cross-Origin-Embedder-Policy":"require-corp",
  "Cross-Origin-Resource-Policy":"same-origin",
};

export default defineConfig({
  build:{ rollupOptions:{ input:["index.html","v4/index.html","air/index.html","legend/index.html","ink/index.html","still/index.html"] } },
  optimizeDeps:{
    exclude:["@mediapipe/tasks-vision"],
  },
  worker:{
    format:"es",
  },
  server:{
    headers:isolationHeaders,
  },
  preview:{
    headers:isolationHeaders,
  },
});
