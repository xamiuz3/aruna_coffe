import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { supabaseServer, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getKasirValidPins, getOwnerValidPasswords, matchesAnySecret } from '@/lib/server-auth';

export type KasirShiftKey = 'Shift Pagi' | 'Shift Malam' | 'Admin Owner';

interface ShiftCredRecord {
  hash: string;
  updatedAt: string;
  updatedBy: string;
}

type StaffCredsMap = Partial<Record<KasirShiftKey, ShiftCredRecord>>;

const PRIVATE_BUCKET = 'aruna-private-config';
const CREDS_FILE = 'staff-credentials.json';

declare global {
  var __aruna_staff_creds_cache__: StaffCredsMap | undefined;
}

function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(plain: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

async function ensurePrivateBucket(): Promise<void> {
  if (!isServerSupabaseConfigured || !supabaseServer) return;
  const { data: buckets } = await supabaseServer.storage.listBuckets();
  if (!buckets?.some(b => b.name === PRIVATE_BUCKET)) {
    await supabaseServer.storage.createBucket(PRIVATE_BUCKET, { public: false });
  }
}

async function readStaffCreds(): Promise<StaffCredsMap> {
  if (isServerSupabaseConfigured && supabaseServer) {
    try {
      const { data, error } = await supabaseServer.storage.from(PRIVATE_BUCKET).download(CREDS_FILE);
      if (!error && data) {
        const text = await data.text();
        const parsed = JSON.parse(text) as StaffCredsMap;
        global.__aruna_staff_creds_cache__ = parsed;
        return parsed;
      }
    } catch {
      // Bucket atau file belum ada, gunakan cache/default
    }
  }
  return global.__aruna_staff_creds_cache__ || {};
}

async function writeStaffCreds(map: StaffCredsMap): Promise<boolean> {
  global.__aruna_staff_creds_cache__ = map;
  if (isServerSupabaseConfigured && supabaseServer) {
    await ensurePrivateBucket();
    const jsonBytes = Buffer.from(JSON.stringify(map, null, 2), 'utf8');
    const { error } = await supabaseServer.storage
      .from(PRIVATE_BUCKET)
      .upload(CREDS_FILE, jsonBytes, {
        contentType: 'application/json',
        upsert: true,
      });
    if (error) {
      throw new Error(error.message);
    }
  }
  return true;
}

export async function verifyKasirShiftPassword(shift: KasirShiftKey, input: string): Promise<boolean> {
  const creds = await readStaffCreds();
  const custom = creds[shift];
  if (custom?.hash) {
    return verifyPasswordHash(input, custom.hash);
  }
  if (shift === 'Admin Owner') {
    return matchesAnySecret(input, getOwnerValidPasswords());
  }
  return matchesAnySecret(input, getKasirValidPins());
}

export async function setKasirShiftPassword(
  shift: KasirShiftKey,
  newPassword: string,
  updatedBy: string
): Promise<void> {
  const current = await readStaffCreds();
  const next: StaffCredsMap = {
    ...current,
    [shift]: {
      hash: hashPassword(newPassword),
      updatedAt: new Date().toISOString(),
      updatedBy,
    },
  };
  await writeStaffCreds(next);
}

export async function getStaffCredentialsMeta() {
  const creds = await readStaffCreds();
  return {
    'Shift Pagi': {
      isCustom: Boolean(creds['Shift Pagi']?.hash),
      updatedAt: creds['Shift Pagi']?.updatedAt || null,
      updatedBy: creds['Shift Pagi']?.updatedBy || null,
    },
    'Shift Malam': {
      isCustom: Boolean(creds['Shift Malam']?.hash),
      updatedAt: creds['Shift Malam']?.updatedAt || null,
      updatedBy: creds['Shift Malam']?.updatedBy || null,
    },
    'Admin Owner': {
      isCustom: Boolean(creds['Admin Owner']?.hash),
      updatedAt: creds['Admin Owner']?.updatedAt || null,
      updatedBy: creds['Admin Owner']?.updatedBy || null,
    },
  };
}
