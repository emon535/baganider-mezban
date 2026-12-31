import crypto from 'node:crypto';
import {
  listRegistrations,
  saveRegistration,
  StoredRegistration,
  summarizeSeats,
  TOTAL_SEATS,
} from './_store.js';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<StoredRegistration>;
    const fullName = String(body.fullName || '').trim();
    const town = String(body.town || '').trim();
    const facebookId = String(body.facebookId || '').trim();
    const phone = String(body.phone || '').trim();
    const isBgsMember = body.isBgsMember === 'No' ? 'No' : 'Yes';
    const guestsAge5Plus = Math.max(1, Math.min(20, Math.floor(Number(body.guestsAge5Plus || 1))));
    const guestsUnder5 = Math.max(0, Math.min(20, Math.floor(Number(body.guestsUnder5 || 0))));
    const paymentStatus = body.paymentStatus === 'Pending' ? 'Pending' : 'Paid';
    const paymentReference = String(body.paymentReference || '').trim();
    const payerBankName = String(body.payerBankName || '').trim();
    const payerAccountName = String(body.payerAccountName || '').trim();
    const notes = String(body.notes || '').trim();

    if (!fullName || !town || !facebookId) {
      return Response.json(
        { ok: false, error: 'অনুগ্রহ করে নাম, শহর এবং ফেসবুক আইডি পূরণ করুন।' },
        { status: 400 }
      );
    }

    if (paymentStatus === 'Paid' && (!paymentReference || !payerBankName || !payerAccountName)) {
      return Response.json(
        {
          ok: false,
          error: 'পেমেন্ট করে থাকলে কোন ব্যাংক, অ্যাকাউন্টের নাম এবং Payment Reference পূরণ করুন।',
        },
        { status: 400 }
      );
    }

    const existing = await listRegistrations();
    const current = summarizeSeats(existing);
    const totalAttendees = guestsAge5Plus + guestsUnder5;

    // Only 5+ paying guests count toward the 200-seat limit
    if (current.seatsBooked + guestsAge5Plus > TOTAL_SEATS) {
      return Response.json(
        {
          ok: false,
          error:
            current.seatsRemaining === 0
              ? 'দুঃখিত, সব ২০০টি আসন পূর্ণ হয়ে গেছে।'
              : `দুঃখিত, বর্তমানে মাত্র ${current.seatsRemaining}টি আসন বাকি আছে।`,
        },
        { status: 409 }
      );
    }

    const randomCode = crypto.randomInt(1000, 9999);
    const bookingId = `BGS-${randomCode}-${Date.now().toString(36).slice(-3).toUpperCase()}`;

    const record: StoredRegistration = {
      bookingId,
      createdAt: new Date().toISOString(),
      fullName,
      town,
      facebookId,
      phone,
      isBgsMember,
      guestsAge5Plus,
      guestsUnder5,
      totalSeats: totalAttendees,
      totalFeeGbp: guestsAge5Plus * 5,
      paymentStatus,
      paymentReference,
      payerBankName,
      payerAccountName,
      notes,
    };

    await saveRegistration(record);

    const seatsBooked = current.seatsBooked + guestsAge5Plus;
    return Response.json(
      {
        ok: true,
        bookingId,
        seatsBooked,
        seatsRemaining: Math.max(0, TOTAL_SEATS - seatsBooked),
        source: 'live',
      },
      { status: 201 }
    );
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : 'Registration failed' },
      { status: 500 }
    );
  }
}
