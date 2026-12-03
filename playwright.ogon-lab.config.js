import { defineConfig } from "@playwright/test";
export default defineConfig({
 testDir:"./tests/ogon-lab", workers:1, timeout:120000,
 use:{baseURL:"http://127.0.0.1:4188",deviceScaleFactor:1,headless:true},
 webServer:{command:"npx vite --host 127.0.0.1 --port 4188 --strictPort",url:"http://127.0.0.1:4188",reuseExistingServer:false},
 outputDir:"ogon-tier-evidence"
});
