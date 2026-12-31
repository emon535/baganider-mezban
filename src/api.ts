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
  payerBankName: string;
  payerAccountName: string;
  notes: string;
}

export interface StoredRegistration extends RegistrationPayload {
  bookingId: string;
  createdAt: string;
  totalSeats: number;
}

export interface RegistrationResponse {
  ok: boolean;
  bookingId: string;
  seatsBooked: number;
  seatsRemaining: number;
  message?: string;
  source: 'live' | 'local-preview';
}

export interface AdminDashboardData {
  totalSeats: number;
  seatsBooked: number;
  seatsRemaining: number;
  childrenUnder5Total?: number;
  registrationsCount: number;
  totalFeePaid: number;
  totalFeePending: number;
  paidCount: number;
  pendingCount: number;
  registrations: StoredRegistration[];
}

export async function fetchSeatStatus(): Promise<SeatStatus> {
  const res = await fetch('/api/seats', { method: 'GET', cache: 'no-store' });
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

export async function submitRegistration(
  payload: RegistrationPayload
): Promise<RegistrationResponse> {
  const res = await fetch('/api/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Registration failed (HTTP ${res.status}).`);
  }

  return {
    ok: true,
    bookingId: data.bookingId,
    seatsBooked: Number(data.seatsBooked),
    seatsRemaining: Number(data.seatsRemaining),
    source: 'live',
  };
}

export async function fetchAdminData(password: string): Promise<AdminDashboardData> {
  const res = await fetch('/api/admin', {
    method: 'GET',
    headers: { 'x-admin-password': password },
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    throw new Error('ভুল পাসওয়ার্ড! আবার চেষ্টা করুন।');
  }
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Failed to load admin data (HTTP ${res.status}).`);
  }
  return data as AdminDashboardData;
}

export async function updateBookingStatus(
  password: string,
  bookingId: string,
  paymentStatus: 'Paid' | 'Pending'
): Promise<StoredRegistration> {
  const res = await fetch('/api/admin', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-password': password,
    },
    body: JSON.stringify({ bookingId, paymentStatus }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Failed to update payment status.');
  }
  return data.registration as StoredRegistration;
}

export async function deleteBooking(password: string, bookingId: string): Promise<void> {
  const res = await fetch(`/api/admin?bookingId=${encodeURIComponent(bookingId)}`, {
    method: 'DELETE',
    headers: { 'x-admin-password': password },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Failed to delete booking.');
  }
}
