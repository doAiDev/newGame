import { build, context } from 'esbuild';
import { copyFileSync, mkdirSync } from 'fs';

const isDev = process.argv.includes('--dev');

mkdirSync('dist', { recursive: true });

const options = {
  entryPoints: ['src/main.ts'],
  bundle: true,
  outfile: 'dist/main.js',
  minify: !isDev,
  target: ['es2020'],
  sourcemap: isDev,
};

if (isDev) {
  const ctx = await context(options);
  await ctx.watch();
  const { host, port } = await ctx.serve({ servedir: 'dist', port: 3000 });
  copyFileSync('index.html', 'dist/index.html');
  console.log(`Dev server: http://${host}:${port}`);
} else {
  await build(options);
  copyFileSync('index.html', 'dist/index.html');
  console.log('✅ Build complete → dist/');
}
