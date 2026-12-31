import { EVENT_CONFIG } from './config';

export interface SeatStatus {
  totalSeats: number;
  seatsBooked: number;
  seatsRemaining: number;
  registrationsCount: number;
  source: 'live' | 'local-preview';
}

export interface RegistrationPayload {
  fullName: string;
  town: string;
  facebookId: string;
  phone: string;
  isBgsMember: 'Yes' | 'No';
  guestsAge5Plus: number;
  guestsUnder5: number;
  totalFeeGbp: number;
  paymentStatus: 'Paid' | 'Pending';
  paymentReference: string;
  notes: string;
}

export interface RegistrationResponse {
  ok: boolean;
  bookingId: string;
  seatsBooked: number;
  seatsRemaining: number;
  message?: string;
  source: 'live' | 'local-preview';
}

const LOCAL_STORAGE_KEY = 'bgs_mezban_preview_bookings_v1';

interface LocalBooking extends RegistrationPayload {
  bookingId: string;
  createdAt: string;
}

function getLocalBookings(): LocalBooking[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalBooking[]) : [];
  } catch {
    return [];
  }
}

export async function fetchSeatStatus(): Promise<SeatStatus> {
  const url = EVENT_CONFIG.appsScriptUrl.trim();
  if (url) {
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) {
      throw new Error(`Could not load live seat count (HTTP ${res.status}).`);
    }
    const data = await res.json();
    return {
      totalSeats: Number(data.totalSeats ?? EVENT_CONFIG.totalSeats),
      seatsBooked: Number(data.seatsBooked ?? 0),
      seatsRemaining: Number(data.seatsRemaining ?? EVENT_CONFIG.totalSeats),
      registrationsCount: Number(data.registrationsCount ?? 0),
      source: 'live',
    };
  }

  // Local preview mode (until Google Apps Script URL is connected)
  const bookings = getLocalBookings();
  const seatsBooked = bookings.reduce(
    (sum, b) => sum + b.guestsAge5Plus + b.guestsUnder5,
    0
  );
  return {
    totalSeats: EVENT_CONFIG.totalSeats,
    seatsBooked,
    seatsRemaining: Math.max(0, EVENT_CONFIG.totalSeats - seatsBooked),
    registrationsCount: bookings.length,
    source: 'local-preview',
  };
}

export async function submitRegistration(
  payload: RegistrationPayload
): Promise<RegistrationResponse> {
  const url = EVENT_CONFIG.appsScriptUrl.trim();

  if (url) {
    // text/plain avoids CORS preflight OPTIONS while still sending valid JSON to Apps Script
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`Registration failed (HTTP ${res.status}). Please try again.`);
    }

    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || 'Could not complete registration.');
    }

    return {
      ok: true,
      bookingId: data.bookingId,
      seatsBooked: Number(data.seatsBooked),
      seatsRemaining: Number(data.seatsRemaining),
      message: data.message,
      source: 'live',
    };
  }

  // Local preview fallback
  const bookings = getLocalBookings();
  const requestedSeats = payload.guestsAge5Plus + payload.guestsUnder5;
  const currentBooked = bookings.reduce(
    (sum, b) => sum + b.guestsAge5Plus + b.guestsUnder5,
    0
  );

  if (currentBooked + requestedSeats > EVENT_CONFIG.totalSeats) {
    throw new Error(
      `Only ${Math.max(0, EVENT_CONFIG.totalSeats - currentBooked)} seats left.`
    );
  }

  const bookingId = `BGS-${Math.floor(1000 + Math.random() * 9000)}`;
  const next: LocalBooking[] = [
    ...bookings,
    { ...payload, bookingId, createdAt: new Date().toISOString() },
  ];
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));

  const seatsBooked = currentBooked + requestedSeats;
  return {
    ok: true,
    bookingId,
    seatsBooked,
    seatsRemaining: Math.max(0, EVENT_CONFIG.totalSeats - seatsBooked),
    source: 'local-preview',
  };
}
