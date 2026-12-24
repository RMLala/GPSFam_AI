import fs from 'node:fs';
import path from 'node:path';

const bumpType = process.argv[2] || 'patch';
if (!['patch', 'minor', 'major'].includes(bumpType)) {
  console.error('Usage: node scripts/bump-version.mjs [patch|minor|major]');
  process.exit(1);
}

const root = process.cwd();
const pkgPath = path.join(root, 'package.json');
const v3Path = path.join(root, 'appforge-v3.json');
const cfgPath = path.join(root, 'src', 'lib', 'appforgeConfig.ts');
const gradlePath = path.join(root, 'android', 'app', 'build.gradle');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const v3 = JSON.parse(fs.readFileSync(v3Path, 'utf8'));

const [major, minor, patch] = String(pkg.version || '1.0.0')
  .split('.')
  .map((n) => Number.parseInt(n, 10) || 0);

let nextVersion = '';
if (bumpType === 'major') nextVersion = `${major + 1}.0.0`;
else if (bumpType === 'minor') nextVersion = `${major}.${minor + 1}.0`;
else nextVersion = `${major}.${minor}.${patch + 1}`;

const nextCode = (Number(v3.versionCode) || 0) + 1;
const today = new Date().toISOString().slice(0, 10);

pkg.version = nextVersion;
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

v3.version = nextVersion;
v3.versionCode = nextCode;
fs.writeFileSync(v3Path, `${JSON.stringify(v3, null, 2)}\n`, 'utf8');

let cfg = fs.readFileSync(cfgPath, 'utf8');
cfg = cfg
  .replace(/version:\s*'[^']+'/, `version: '${nextVersion}'`)
  .replace(/versionCode:\s*\d+/, `versionCode: ${nextCode}`)
  .replace(/releaseDate:\s*'[^']+'/, `releaseDate: '${today}'`);
fs.writeFileSync(cfgPath, cfg, 'utf8');

let gradle = fs.readFileSync(gradlePath, 'utf8');
gradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${nextCode}`)
  .replace(/versionName\s+"[^"]+"/, `versionName "${nextVersion}"`);
fs.writeFileSync(gradlePath, gradle, 'utf8');

const lockPath = path.join(root, 'package-lock.json');
if (fs.existsSync(lockPath)) {
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  lock.version = nextVersion;
  if (lock.packages && lock.packages['']) {
    lock.packages[''].version = nextVersion;
  }
  fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
}

console.log(`Version updated to ${nextVersion} (versionCode ${nextCode}, date ${today}).`);
