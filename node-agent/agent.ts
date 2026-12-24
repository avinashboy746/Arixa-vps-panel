import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import dotenv from 'dotenv';
import express from 'express';
import { controlDomain, createVmDiskAndDefine, listLibvirtDomains } from './libvirt-commands.ts';

dotenv.config();

const PORT = Number(process.env.NODE_AGENT_PORT || 9443);
const HOST = process.env.NODE_AGENT_HOST || '127.0.0.1';
const SECRET = process.env.NODE_AGENT_SECRET || '';
const STORAGE_DIR = process.env.LIBVIRT_STORAGE_DIR || '/var/lib/libvirt/images/arixa';
const BASE_IMAGE = process.env.ARIXA_BASE_IMAGE || '/var/lib/arixa-vps/images/ubuntu-24.04-server-cloudimg-amd64.img';

if (!SECRET) {
  console.error('[arixa-agent] NODE_AGENT_SECRET is missing. Refusing to bind unauthenticated agent.');
  process.exit(1);
}

const app = express();
app.use(express.json({ limit: '512kb' }));

function verifyHmac(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const ts = String(req.headers['x-arixa-timestamp'] || '');
  const sig = String(req.headers['x-arixa-signature'] || '');
  if (!ts || !sig) {
    res.status(401).json({ error: 'Missing agent HMAC headers.' });
    return;
  }
  const ageMs = Math.abs(Date.now() - Number(ts));
  if (!Number.isFinite(ageMs) || ageMs > 5 * 60 * 1000) {
    res.status(401).json({ error: 'Agent request timestamp expired.' });
    return;
  }
  const payload = `${ts}.${JSON.stringify(req.body || {})}`;
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(403).json({ error: 'Invalid agent signature.' });
    return;
  }
  next();
}

app.use(verifyHmac);

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    kvmAvailable: fs.existsSync('/dev/kvm'),
    totalRamMb: Math.round(os.totalmem() / 1024 / 1024),
    freeRamMb: Math.round(os.freemem() / 1024 / 1024),
    cpuCores: os.cpus().length,
    loadAvg: os.loadavg(),
    uptimeSec: Math.round(os.uptime()),
  });
});

app.get('/domains', async (_req, res) => {
  try {
    const domains = await listLibvirtDomains();
    res.json({ domains });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message, code: 'NODE_AGENT_DISCONNECTED' });
  }
});

app.post('/domains/create', async (req, res) => {
  try {
    if (!fs.existsSync('/dev/kvm')) {
      res.status(503).json({ error: 'KVM device /dev/kvm unavailable on this host.', code: 'KVM_UNAVAILABLE' });
      return;
    }
    const result = await createVmDiskAndDefine({
      ...req.body,
      baseImagePath: BASE_IMAGE,
      storageDir: STORAGE_DIR,
    });
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message, code: 'VPS_CREATION_FAILED' });
  }
});

app.post('/domains/:name/action', async (req, res) => {
  try {
    const action = req.body?.action as 'start' | 'shutdown' | 'destroy' | 'reboot';
    const output = await controlDomain(req.params.name, action);
    res.json({ ok: true, output });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.listen(PORT, HOST, () => {
  console.log(`[arixa-agent] Listening securely on http://${HOST}:${PORT}`);
});
