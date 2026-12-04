import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/cv-a1',
  testMatch:/dynamic\.spec\.js/,
  timeout:300000,
  workers:1,
  use:{baseURL:'http://127.0.0.1:4195',browserName:'chromium',headless:true,
    trace:'off',screenshot:'off',video:'off'},
  webServer:{
    command:'npx vite preview --config tests/cv-a1/vite.config.js --host 127.0.0.1 --port 4195 --strictPort',
    url:'http://127.0.0.1:4195/tests/cv-a1/harness.html',
    reuseExistingServer:false,timeout:30000,
  },
});
