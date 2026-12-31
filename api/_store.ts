import { del, get, list, put } from '@vercel/blob';
import crypto from 'node:crypto';

export const TOTAL_SEATS = 200;
const PREFIX = 'registrations/';

export interface StoredRegistration {
  bookingId: string;
  createdAt: string;
  fullName: string;
  town: string;
  facebookId: string;
  phone: string;
  isBgsMember: 'Yes' | 'No';
  guestsAge5Plus: number;
  guestsUnder5: number;
  totalSeats: number;
  totalFeeGbp: number;
  paymentStatus: 'Paid' | 'Pending';
  paymentReference: string;
  payerBankName: string;
  payerAccountName: string;
  notes: string;
}

export function verifyAdminPassword(provided: string | null | undefined): boolean {
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected || !provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function readStreamToString(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function listRegistrations(): Promise<StoredRegistration[]> {
  const blobs: Array<{ pathname: string; url: string }> = [];
  let cursor: string | undefined;

  do {
    const page = await list({ prefix: PREFIX, cursor, limit: 1000 });
    for (const b of page.blobs) {
      if (b.pathname.endsWith('.json')) {
        blobs.push({ pathname: b.pathname, url: b.url });
      }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const items = await Promise.all(
    blobs.map(async (b) => {
      try {
        const res = await get(b.pathname, { access: 'private' });
        if (!res || res.statusCode !== 200 || !res.stream) return null;
        const text = await readStreamToString(res.stream);
        return JSON.parse(text) as StoredRegistration;
      } catch {
        return null;
      }
    })
  );

  return items
    .filter((item): item is StoredRegistration => item !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getRegistrationById(bookingId: string): Promise<StoredRegistration | null> {
  const safeId = bookingId.replace(/[^A-Z0-9-]/gi, '');
  if (!safeId) return null;
  try {
    const res = await get(`${PREFIX}${safeId}.json`, { access: 'private' });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const text = await readStreamToString(res.stream);
    return JSON.parse(text) as StoredRegistration;
  } catch {
    return null;
  }
}

export async function saveRegistration(record: StoredRegistration): Promise<void> {
  await put(`${PREFIX}${record.bookingId}.json`, JSON.stringify(record), {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

export async function deleteRegistrationById(bookingId: string): Promise<boolean> {
  const safeId = bookingId.replace(/[^A-Z0-9-]/gi, '');
  if (!safeId) return false;
  const targetPath = `${PREFIX}${safeId}.json`;
  const { blobs } = await list({ prefix: targetPath, limit: 10 });
  const match = blobs.find((b) => b.pathname === targetPath);
  if (!match) return false;
  await del(match.url);
  return true;
}

export function summarizeSeats(records: StoredRegistration[]) {
  // Only 5+ paying guests count toward the 200-seat (£1,000) capacity
  const seatsBooked = records.reduce((sum, r) => sum + Number(r.guestsAge5Plus || 0), 0);
  const childrenUnder5Total = records.reduce((sum, r) => sum + Number(r.guestsUnder5 || 0), 0);
  return {
    totalSeats: TOTAL_SEATS,
    seatsBooked,
    seatsRemaining: Math.max(0, TOTAL_SEATS - seatsBooked),
    childrenUnder5Total,
    registrationsCount: records.length,
  };
}
