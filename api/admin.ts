import {
  deleteRegistrationById,
  getRegistrationById,
  listRegistrations,
  saveRegistration,
  summarizeSeats,
  verifyAdminPassword,
} from './_store.js';

function unauthorized() {
  return Response.json({ ok: false, error: 'Invalid admin password.' }, { status: 401 });
}

export async function GET(request: Request) {
  const password = request.headers.get('x-admin-password');
  if (!verifyAdminPassword(password)) return unauthorized();

  try {
    const registrations = await listRegistrations();
    const seats = summarizeSeats(registrations);

    let totalFeePaid = 0;
    let totalFeePending = 0;
    let paidCount = 0;
    let pendingCount = 0;

    for (const r of registrations) {
      if (r.paymentStatus === 'Paid') {
        totalFeePaid += Number(r.totalFeeGbp || 0);
        paidCount += 1;
      } else {
        totalFeePending += Number(r.totalFeeGbp || 0);
        pendingCount += 1;
      }
    }

    return Response.json(
      {
        ok: true,
        ...seats,
        totalFeePaid,
        totalFeePending,
        paidCount,
        pendingCount,
        registrations,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to load registrations' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const password = request.headers.get('x-admin-password');
  if (!verifyAdminPassword(password)) return unauthorized();

  try {
    const body = (await request.json()) as {
      bookingId?: string;
      paymentStatus?: 'Paid' | 'Pending';
      paymentReference?: string;
    };

    if (!body.bookingId) {
      return Response.json({ ok: false, error: 'bookingId is required' }, { status: 400 });
    }

    const existing = await getRegistrationById(body.bookingId);
    if (!existing) {
      return Response.json({ ok: false, error: 'Booking not found' }, { status: 404 });
    }

    const updated = {
      ...existing,
      paymentStatus: body.paymentStatus ?? existing.paymentStatus,
      paymentReference:
        body.paymentReference !== undefined ? body.paymentReference.trim() : existing.paymentReference,
    };

    await saveRegistration(updated);
    return Response.json({ ok: true, registration: updated }, { status: 200 });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to update booking' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const password = request.headers.get('x-admin-password');
  if (!verifyAdminPassword(password)) return unauthorized();

  try {
    const url = new URL(request.url);
    const bookingId = url.searchParams.get('bookingId') || '';
    if (!bookingId) {
      return Response.json({ ok: false, error: 'bookingId is required' }, { status: 400 });
    }
    const deleted = await deleteRegistrationById(bookingId);
    if (!deleted) {
      return Response.json({ ok: false, error: 'Booking not found' }, { status: 404 });
    }
    return Response.json({ ok: true }, { status: 200 });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to delete booking' },
      { status: 500 }
    );
  }
}
