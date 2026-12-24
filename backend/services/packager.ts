import fs from 'node:fs';
import path from 'node:path';
import * as archiverModule from 'archiver';
import type { Response } from 'express';

const createArchiver = ((archiverModule as unknown as { default?: (format: string, opts?: Record<string, unknown>) => archiverModule.Archiver }).default ??
  (archiverModule as unknown as (format: string, opts?: Record<string, unknown>) => archiverModule.Archiver));

const INCLUDED_PATHS = [
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'index.html',
  'server.ts',
  'Dockerfile',
  'docker-compose.yml',
  '.dockerignore',
  '.codesandbox',
  '.env.example',
  'README.md',
  'src',
  'backend',
  'node-agent',
  'database',
  'virtualization',
  'installer',
  'nginx',
  'scripts',
];

export interface PackageFilePreview {
  path: string;
  sizeBytes: number;
  category: string;
}

export function listPackageFiles(): PackageFilePreview[] {
  const root = process.cwd();
  const results: PackageFilePreview[] = [];

  function walk(absPath: string, relPrefix: string) {
    if (!fs.existsSync(absPath)) return;
    const stat = fs.statSync(absPath);
    if (stat.isFile()) {
      if (relPrefix.endsWith('.jpg') || relPrefix.endsWith('.png')) return;
      const top = relPrefix.split('/')[0] || 'root';
      results.push({ path: relPrefix, sizeBytes: stat.size, category: top });
      return;
    }
    const entries = fs.readdirSync(absPath).sort();
    for (const entry of entries) {
      if (entry === 'node_modules' || entry === 'dist' || entry === 'data') continue;
      walk(path.join(absPath, entry), `${relPrefix}/${entry}`);
    }
  }

  for (const item of INCLUDED_PATHS) {
    walk(path.resolve(root, item), item);
  }
  return results;
}

export function readSafePackageFile(requestedPath: string): { path: string; content: string } | null {
  const root = process.cwd();
  const normalized = path.posix.normalize(requestedPath).replace(/^\/+/, '');
  const topSegment = normalized.split('/')[0];
  if (!INCLUDED_PATHS.includes(topSegment)) return null;

  const resolved = path.resolve(root, normalized);
  if (!resolved.startsWith(root + path.sep) || !fs.existsSync(resolved)) return null;
  const stat = fs.statSync(resolved);
  if (!stat.isFile() || stat.size > 200_000) return null;

  return {
    path: normalized,
    content: fs.readFileSync(resolved, 'utf8'),
  };
}

export function streamArixaPackageZip(res: Response): void {
  const root = process.cwd();
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="arixa-vps-panel.zip"');

  const archive = createArchiver('zip', { zlib: { level: 6 } });
  archive.on('error', (err: Error) => {
    if (!res.headersSent) {
      res.status(500).json({ error: `Failed to package ARIXA archive: ${err.message}` });
    }
  });
  archive.pipe(res);

  for (const item of INCLUDED_PATHS) {
    const absPath = path.resolve(root, item);
    if (!fs.existsSync(absPath)) continue;
    const stat = fs.statSync(absPath);
    if (stat.isFile()) {
      archive.file(absPath, { name: `arixa-vps/${item}` });
    } else if (stat.isDirectory()) {
      archive.directory(absPath, `arixa-vps/${item}`);
    }
  }

  void archive.finalize();
}
