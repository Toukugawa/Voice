import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import * as esbuild from 'esbuild';

const ROOT_DIR = process.cwd();
const RELEASE_DIR = path.join(ROOT_DIR, 'release');
const STAGE_DIR = path.join(RELEASE_DIR, 'KestrelVoice-win-x64');
const SEA_BUILD_DIR = path.join(RELEASE_DIR, 'sea-build');
const stageOnly = process.argv.includes('--stage-only');

function run(cmd, options = {}) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: ROOT_DIR, ...options });
}

async function main() {
  console.log('1/4 Building production React frontend (dist/)...');
  run('npm run build');

  console.log('2/4 Bundling standalone Express server (CJS for Node SEA)...');
  fs.rmSync(STAGE_DIR, { recursive: true, force: true });
  fs.rmSync(SEA_BUILD_DIR, { recursive: true, force: true });
  fs.mkdirSync(STAGE_DIR, { recursive: true });
  fs.mkdirSync(SEA_BUILD_DIR, { recursive: true });

  // Lightweight production entry wrapper (esbuild defines NODE_ENV="production" at bundle time)
  const seaEntryPath = path.join(SEA_BUILD_DIR, 'sea-entry.ts');
  fs.writeFileSync(seaEntryPath, `import '../../server.ts';\n`, 'utf8');

  const bundledServerPath = path.join(SEA_BUILD_DIR, 'kestrel-server.cjs');
  await esbuild.build({
    entryPoints: [seaEntryPath],
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    outfile: bundledServerPath,
    // Keep native addon better-sqlite3 and dev-only vite external
    external: ['better-sqlite3', 'vite', 'lightningcss', '@tailwindcss/oxide'],
    define: {
      'process.env.NODE_ENV': '"production"',
    },
  });

  console.log('3/4 Staging portable runtime assets...');
  fs.cpSync(path.join(ROOT_DIR, 'dist'), path.join(STAGE_DIR, 'dist'), { recursive: true });
  if (fs.existsSync(path.join(ROOT_DIR, '.env.example'))) {
    fs.copyFileSync(path.join(ROOT_DIR, '.env.example'), path.join(STAGE_DIR, '.env.example'));
  }

  // Copy native better-sqlite3 module (plus its runtime helper bindings/file-uri-to-path)
  const runtimeDeps = ['better-sqlite3', 'bindings', 'file-uri-to-path'];
  for (const dep of runtimeDeps) {
    const srcDep = path.join(ROOT_DIR, 'node_modules', dep);
    if (fs.existsSync(srcDep)) {
      fs.cpSync(srcDep, path.join(STAGE_DIR, 'node_modules', dep), { recursive: true });
    }
  }

  // Always copy the compiled CJS server alongside so users can also run `node kestrel-server.cjs`
  fs.copyFileSync(bundledServerPath, path.join(STAGE_DIR, 'kestrel-server.cjs'));

  if (stageOnly || process.platform !== 'win32') {
    console.log('');
    console.log('Portable server bundle & frontend staged at:', STAGE_DIR);
    if (process.platform !== 'win32') {
      console.log(
        'Skipping native Windows .exe SEA injection because current OS is',
        process.platform,
        '(run `npm run build:exe` on Windows 11 or push to GitHub to run .github/workflows/build-windows-exe.yml).'
      );
    }
    return;
  }

  console.log('4/4 Packaging KestrelVoice.exe via Node.js 22 SEA...');
  const seaConfigPath = path.join(SEA_BUILD_DIR, 'sea-config.json');
  const seaBlobPath = path.join(SEA_BUILD_DIR, 'sea-prep.blob');
  fs.writeFileSync(
    seaConfigPath,
    JSON.stringify(
      {
        main: bundledServerPath,
        output: seaBlobPath,
        disableExperimentalSEAWarning: true,
        useCodeCache: false,
      },
      null,
      2
    ),
    'utf8'
  );

  run(`node --experimental-sea-config "${seaConfigPath}"`);

  const targetExe = path.join(STAGE_DIR, 'KestrelVoice.exe');
  fs.copyFileSync(process.execPath, targetExe);

  // Strip Authenticode signature if signtool is installed, then inject SEA blob using postject
  try {
    run(`signtool remove /s "${targetExe}"`);
  } catch {
    // signtool is optional on dev machines without Windows SDK
  }

  run(
    `npx --yes postject "${targetExe}" NODE_SEA_BLOB "${seaBlobPath}" --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2`
  );

  console.log('');
  console.log('Successfully built Windows executable:', targetExe);
}

main().catch((err) => {
  console.error('Windows EXE build failed:', err);
  process.exit(1);
});
