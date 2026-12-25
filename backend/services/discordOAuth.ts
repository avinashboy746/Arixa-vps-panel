import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 15 * 60 * 1000; // Short-lived bridge session to hand Bearer token to SPA
const MAX_SESSIONS = 2000;

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

interface DiscordBridgeSession {
  userId: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __arixaOAuthStates?: Map<string, PendingStateEntry>;
  __arixaDiscordBridgeSessions?: Map<string, DiscordBridgeSession>;
};

const pendingStates = (globalStore.__arixaOAuthStates ??= new Map());
const bridgeSessions = (globalStore.__arixaDiscordBridgeSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function getDiscordRedirectUri(): string {
  return `${getAppUrl()}/auth/callback`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function createBridgeSession(userId: string): string {
  const now = Date.now();
  for (const [key, entry] of bridgeSessions.entries()) {
    if (entry.expiresAt <= now) bridgeSessions.delete(key);
  }
  while (bridgeSessions.size >= MAX_SESSIONS) {
    const oldest = bridgeSessions.keys().next().value;
    if (!oldest) break;
    bridgeSessions.delete(oldest);
  }
  const sid = crypto.randomBytes(32).toString('hex');
  bridgeSessions.set(sid, { userId, expiresAt: now + SESSION_TTL_MS });
  return sid;
}

export function consumeBridgeSession(sessionId: string | undefined): string | null {
  if (!sessionId) return null;
  const entry = bridgeSessions.get(sessionId);
  if (!entry) return null;
  bridgeSessions.delete(sessionId);
  if (entry.expiresAt <= Date.now()) return null;
  return entry.userId;
}

export function isValidDiscordWebhookUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const isDiscordHost =
      host === 'discord.com' ||
      host === 'discordapp.com' ||
      host === 'canary.discord.com' ||
      host === 'ptb.discord.com';
    return isDiscordHost && /^\/api\/(v\d+\/)?webhooks\/\d+\/[A-Za-z0-9._-]+$/.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function maskSecret(value: string): string {
  if (!value) return '';
  if (value.length <= 6) return '••••••';
  return `${'•'.repeat(10)}${value.slice(-4)}`;
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Discord authentication failed.' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Discord sign-in successful. This window will close automatically.'
    : 'Discord sign-in failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>ARIXA Discord Auth</title></head>
  <body style="background:#05070e;color:#e6eefc;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p style="font-size:14px;opacity:0.9;">${statusText}</p>
  </body>
</html>`;
}
