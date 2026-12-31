import { listRegistrations, summarizeSeats } from './_store.js';

export async function GET() {
  try {
    const records = await listRegistrations();
    const summary = summarizeSeats(records);
    return Response.json(
      { ...summary, source: 'live' },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Failed to load seats' },
      { status: 500 }
    );
  }
}
