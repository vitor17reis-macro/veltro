const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ARCH_MAP = {
  0: 'ia32',
  1: 'x64',
  2: 'armv7l',
  3: 'arm64',
  4: 'universal',
};

/**
 * Installs the Electron-ABI native binary for better-sqlite3 directly into the
 * unpacked resources directory so the local Node ABI module in node_modules stays untouched.
 */
exports.default = async function afterPack(context) {
  const platform = context.electronPlatformName;
  const arch = typeof context.arch === 'number' ? ARCH_MAP[context.arch] || String(context.arch) : String(context.arch);

  if (arch === 'universal') {
    throw new Error('afterPack does not support universal single-pass arch; build x64/arm64 slices separately.');
  }

  const electronVersion =
    (context.packager && context.packager.config && context.packager.config.electronVersion) ||
    require(path.resolve(__dirname, '..', 'node_modules', 'electron', 'package.json')).version;

  const sqliteDir =
    platform === 'darwin'
      ? path.join(
          context.appOutDir,
          `${context.packager.appInfo.productFilename}.app`,
          'Contents',
          'Resources',
          'app.asar.unpacked',
          'node_modules',
          'better-sqlite3'
        )
      : path.join(context.appOutDir, 'resources', 'app.asar.unpacked', 'node_modules', 'better-sqlite3');

  if (!fs.existsSync(sqliteDir)) {
    throw new Error(`Unpacked better-sqlite3 directory not found: ${sqliteDir}`);
  }

  const prebuildBin = require.resolve('prebuild-install/bin', {
    paths: [fs.realpathSync(path.resolve(__dirname, '..', 'node_modules', 'better-sqlite3'))],
  });

  console.log(`[afterPack] Installing better-sqlite3 prebuild for electron@${electronVersion} (${platform}-${arch}) in ${sqliteDir}`);
  execFileSync(
    process.execPath,
    [
      prebuildBin,
      '--runtime',
      'electron',
      '--target',
      electronVersion,
      '--platform',
      platform,
      '--arch',
      arch,
      '--force',
    ],
    {
      cwd: sqliteDir,
      stdio: 'inherit',
    }
  );
};
