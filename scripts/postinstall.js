import { existsSync, mkdirSync, cpSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

console.log('📦 Running postinstall script...');

try {
  const publicFFmpegDir = join(projectRoot, 'public', 'ffmpeg');
  const ffmpegCoreSource = join(projectRoot, 'node_modules', '@ffmpeg', 'core', 'dist');

  if (!existsSync(ffmpegCoreSource)) {
    console.warn('⚠️  FFmpeg core not found at:', ffmpegCoreSource);
    console.warn('⚠️  Skipping FFmpeg setup. You may need to run npm install again.');
    process.exit(0);
  }

  if (!existsSync(publicFFmpegDir)) {
    console.log('📁 Creating directory:', publicFFmpegDir);
    mkdirSync(publicFFmpegDir, { recursive: true });
  }

  // Skip copy when destination is already up to date (faster installs).
  const esmSource = join(ffmpegCoreSource, 'esm', 'ffmpeg-core.js');
  const esmDest = join(publicFFmpegDir, 'esm', 'ffmpeg-core.js');
  let skipCopy = false;
  if (existsSync(esmSource) && existsSync(esmDest)) {
    try {
      const srcMtime = statSync(esmSource).mtimeMs;
      const destMtime = statSync(esmDest).mtimeMs;
      if (destMtime >= srcMtime) skipCopy = true;
    } catch (_) {}
  }
  if (skipCopy) {
    console.log('✅ FFmpeg core already up to date, skipping copy.');
    process.exit(0);
  }

  console.log('📋 Copying FFmpeg core files...');
  cpSync(ffmpegCoreSource, publicFFmpegDir, { recursive: true });

  console.log('✅ Postinstall complete!');
  console.log('📂 FFmpeg files copied to:', publicFFmpegDir);
} catch (error) {
  console.error('❌ Postinstall error:', error.message);
  process.exit(1);
}
