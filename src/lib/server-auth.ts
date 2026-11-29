// Server-only session signing & verification (Edge + Node Web Crypto compatible)

export const ADMIN_COOKIE_NAME = 'aruna_admin_session';
const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;

export interface ServerAdminSession {
  username: string;
  role: 'owner' | 'admin' | 'kasir';
  shift: 'Shift Pagi' | 'Shift Malam' | 'Admin Owner';
  name: string;
  loginAt: string;
  expiresAt: number;
}

function getSigningSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'aruna-server-session-secret-change-in-prod'
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getHmacKey(usage: 'sign' | 'verify'): Promise<CryptoKey> {
  const secret = new TextEncoder().encode(getSigningSecret());
  return crypto.subtle.importKey(
    'raw',
    secret,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage]
  );
}

export async function signAdminSession(session: Omit<ServerAdminSession, 'expiresAt' | 'loginAt'>): Promise<{ token: string; payload: ServerAdminSession }> {
  const payload: ServerAdminSession = {
    ...session,
    loginAt: new Date().toISOString(),
    expiresAt: Date.now() + SESSION_DURATION_MS,
  };
  const dataBytes = new TextEncoder().encode(JSON.stringify(payload));
  const dataB64 = toBase64Url(dataBytes);
  const key = await getHmacKey('sign');
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(dataB64));
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return { token: `${dataB64}.${sigB64}`, payload };
}

export async function verifyAdminSessionToken(token?: string | null): Promise<ServerAdminSession | null> {
  if (!token || !token.includes('.')) return null;
  const [dataB64, sigB64] = token.split('.');
  if (!dataB64 || !sigB64) return null;

  try {
    const key = await getHmacKey('verify');
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes.buffer as ArrayBuffer,
      new TextEncoder().encode(dataB64)
    );
    if (!valid) return null;

    const jsonStr = new TextDecoder().decode(fromBase64Url(dataB64));
    const parsed = JSON.parse(jsonStr) as ServerAdminSession;
    if (!parsed || typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
      return null;
    }
    if (!parsed.role || !parsed.username) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getKasirValidPins(): string[] {
  if (process.env.KASIR_PIN) return [process.env.KASIR_PIN];
  return ['1234', '123456', '1988', 'kasir1988'];
}

export function getOwnerValidPasswords(): string[] {
  if (process.env.ADMIN_OWNER_PASSWORD) return [process.env.ADMIN_OWNER_PASSWORD];
  return ['aruna1988', 'admin123', 'owner1988', '1988'];
}

export function safeCompare(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

export function matchesAnySecret(input: string, secrets: string[]): boolean {
  let matched = false;
  for (const s of secrets) {
    if (safeCompare(input, s)) matched = true;
  }
  return matched;
}

export function getSessionCookieOptions(expiresAt: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: new Date(expiresAt),
  };
}
