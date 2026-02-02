/**
 * TikTok video download using yt-dlp only (no Apify).
 * Does not modify any existing download logic; call this only for TikTok URLs.
 */
import { spawn } from 'node:child_process';
import { platform } from 'node:os';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const YT_DLP_PATHS = platform() === 'win32'
  ? [
      join(process.cwd(), 'public', 'venv', 'Scripts', 'yt-dlp.exe'),
      'yt-dlp',
    ]
  : [
      join(process.cwd(), 'public', 'venv', 'bin', 'yt-dlp'),
      '/usr/bin/yt-dlp',
      '/usr/local/bin/yt-dlp',
      'yt-dlp',
    ];

function resolveYtDlpPath(projectRoot) {
  const venvWin = join(projectRoot, 'public', 'venv', 'Scripts', 'yt-dlp.exe');
  const venvUnix = join(projectRoot, 'public', 'venv', 'bin', 'yt-dlp');
  const candidates = projectRoot
    ? [venvWin, venvUnix, '/usr/bin/yt-dlp', '/usr/local/bin/yt-dlp', 'yt-dlp']
    : YT_DLP_PATHS;
  for (const p of candidates) {
    if (p === 'yt-dlp') return p;
    if (existsSync(p)) return p;
  }
  return 'yt-dlp';
}

/**
 * Download a TikTok video using only yt-dlp.
 * @param {string} urlStr - TikTok video URL
 * @param {string} safeId - Unique id for output filename
 * @param {string} downloadsDir - Absolute path to downloads directory
 * @param {string} [projectRoot] - Project root (for venv and cookies paths)
 * @returns {Promise<{ fileName: string }>}
 */
export async function downloadTikTokViaYtDlpOnly(urlStr, safeId, downloadsDir, projectRoot = '') {
  const ytDlpPath = resolveYtDlpPath(projectRoot);
  const outputTemplate = join(downloadsDir, `${safeId}.%(ext)s`);

  const runOne = (format) =>
    new Promise((resolve, reject) => {
      const args = ['-f', format, '--merge-output-format', 'mp4', '-o', outputTemplate, urlStr];
      if (projectRoot) {
        const cookiesPath = join(projectRoot, 'cookies.txt');
        const ytCookiesPath = join(projectRoot, 'youtube_cookies.txt');
        if (existsSync(cookiesPath)) args.push('--cookies', cookiesPath);
        else if (existsSync(ytCookiesPath)) args.push('--cookies', ytCookiesPath);
      }
      const proxyUrl = process.env.PROXY_URL?.replace(/\s+/g, '').trim()?.replace(/^["']|["']$/g, '');
      if (proxyUrl) args.push('--proxy', proxyUrl);
      const useImpersonate = /^(true|1|yes)$/i.test(String(process.env.TIKTOK_USE_IMPERSONATE ?? '').trim());
      if (useImpersonate) args.push('--impersonate', 'chrome');

      const child = spawn(ytDlpPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
      child.on('error', reject);
      child.on('close', (code) => resolve({ code: code ?? -1, stderr }));
    });

  const attempts = ['bv*+ba/b', 'best[height<=1080]'];
  let lastStderr = '';
  for (const format of attempts) {
    const { code, stderr } = await runOne(format);
    lastStderr = stderr || '';
    if (code === 0) {
      const files = readdirSync(downloadsDir);
      const prefix = `${safeId}.`;
      const found = files.find((name) => name.startsWith(prefix) && name.toLowerCase().endsWith('.mp4'));
      if (found) return { fileName: found };
    }
  }
  const impersonateUnavailable = /impersonate target .* is not available/i.test(lastStderr);
  const msg = impersonateUnavailable
    ? 'TikTok: curl-impersonate is not available. On Railway, unset TIKTOK_USE_IMPERSONATE (or set to false) in Variables, or use a Dockerfile that includes curl-impersonate.'
    : (lastStderr || 'TikTok download via yt-dlp failed');
  throw new Error(msg);
}
