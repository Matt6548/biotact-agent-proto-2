import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/cv-stability-controls',
  testMatch:/controls\.spec\.js/,
  timeout:300000,
  workers:1,
  use:{baseURL:'http://127.0.0.1:4193',browserName:'chromium',headless:true,
    trace:'off',screenshot:'off',video:'off'},
  webServer:{
    command:'npx vite preview --config tests/cv-stability-lab/vite.config.js --host 127.0.0.1 --port 4193 --strictPort',
    url:'http://127.0.0.1:4193/tests/cv-stability-lab/harness.html',
    reuseExistingServer:false,timeout:30000,
  },
});
