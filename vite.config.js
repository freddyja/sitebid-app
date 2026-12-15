import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

function versionJson() {
  return {
    name: 'sitebid-version',
    apply: 'build',
    generateBundle() {
      const sha = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
      const built = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: 'v008', sha, sha7: sha.slice(0, 7), buildDate: built }, null, 2) + '\n',
      });
    },
  };
}

function runningSha() {
  try { return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim(); }
  catch (e) { return ''; }
}

export default defineConfig({
  base: './',
  define: { __SITEBID_SHA__: JSON.stringify(runningSha()) },
  plugins: [versionJson()],
  build: { outDir: 'dist', emptyOutDir: true },
});
