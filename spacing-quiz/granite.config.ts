import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
  appName: 'spacing-quiz',
  brand: {
    displayName: '띄어쓰기 퀴즈',
    primaryColor: '#3182F6',
    icon: 'https://static.toss.im/assets/apps-in-toss/icon/logo.png',
  },
  web: {
    host: 'localhost',
    port: 3000,
    commands: {
      dev: 'node build.mjs --dev',
      build: 'node build.mjs',
    },
  },
  webViewProps: {
    type: 'game',
  },
  outdir: 'dist',
});
