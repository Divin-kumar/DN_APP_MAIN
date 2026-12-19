import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config.js';

export default defineConfig({
  ...base,
  testMatch: ['**/backup-phase7.spec.js', '**/guest-phone-controls.spec.js'],
  grep: /@guest-mobile/,
  use: {
    ...base.use,
    ...devices['iPhone 15 Plus'],
    browserName: 'webkit',
    launchOptions: {},
  },
});
