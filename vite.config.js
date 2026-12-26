import { defineConfig } from "vite";

const isolationHeaders={
  "Cross-Origin-Opener-Policy":"same-origin",
  "Cross-Origin-Embedder-Policy":"require-corp",
  "Cross-Origin-Resource-Policy":"same-origin",
};

export default defineConfig({
  define:{"import.meta.env.OPEN_PRACTICE":JSON.stringify(process.env.VERCEL_PROJECT_ID==="prj_MR1ueUGrokxaw1mmuJg1gJQZoqGW"||process.env.SVECHA_DEMO==="1")},
  build:{ rollupOptions:{ input:["index.html","v4/index.html","air/index.html","legend/index.html","arcade/index.html","ink/index.html","still/index.html"] } },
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
