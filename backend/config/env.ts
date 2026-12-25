import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

// Ephemeral fallback signing key when ARIXA_SESSION_SECRET is not provided in env
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT || 3000),
  panelHost: (process.env.PANEL_HOST || process.env.HOST || '0.0.0.0').trim(),
  nodeEnv: process.env.NODE_ENV || 'development',
  adminUsername: (process.env.ARIXA_ADMIN_USERNAME || 'admin').trim(),
  adminPasswordOverride: process.env.ARIXA_ADMIN_PASSWORD || '',
  sessionSecret: process.env.ARIXA_SESSION_SECRET || EPHEMERAL_SESSION_SECRET,
  appUrl: process.env.APP_URL || '',
  pg: {
    host: process.env.PGHOST || '',
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE || '',
    user: process.env.PGUSER || '',
    password: process.env.PGPASSWORD || '',
  },
  nodeAgent: {
    host: process.env.NODE_AGENT_HOST || '127.0.0.1',
    port: Number(process.env.NODE_AGENT_PORT || 9443),
    secret: process.env.NODE_AGENT_SECRET || '',
  },
  libvirt: {
    uri: process.env.LIBVIRT_URI || 'qemu:///system',
    storagePool: process.env.LIBVIRT_STORAGE_POOL || 'arixa-pool',
    network: process.env.LIBVIRT_NETWORK || 'arixa-br0',
  },
  hostReservedRamMb: Number(process.env.HOST_RESERVED_RAM_MB || 2048),
  panelReservedRamMb: Number(process.env.PANEL_RESERVED_RAM_MB || 1024),
  discord: {
    clientId: (process.env.DISCORD_CLIENT_ID || '').trim(),
    clientSecret: (process.env.DISCORD_CLIENT_SECRET || '').trim(),
    botToken: (process.env.DISCORD_BOT_TOKEN || '').trim(),
    webhookUrl: (process.env.DISCORD_WEBHOOK_URL || '').trim(),
  },
  isPostgresConfigured(): boolean {
    return Boolean(this.pg.host && this.pg.database && this.pg.user && this.pg.password);
  },
};
