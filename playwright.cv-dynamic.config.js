import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/cv-dynamic-lab',
  testMatch:/dynamic\.spec\.js/,
  timeout:180000,
  workers:1,
  use:{baseURL:'http://127.0.0.1:4194',browserName:'chromium',headless:true,
    trace:'off',screenshot:'off',video:'off'},
  webServer:{
    command:'npx vite preview --config tests/cv-dynamic-lab/vite.config.js --host 127.0.0.1 --port 4194 --strictPort',
    url:'http://127.0.0.1:4194/tests/cv-dynamic-lab/harness.html',
    reuseExistingServer:false,timeout:30000,
  },
});
