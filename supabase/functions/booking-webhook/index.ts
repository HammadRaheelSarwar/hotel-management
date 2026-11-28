// Supabase Edge Function: Automated Booking Confirmation Dispatch
// Deploy via: supabase functions deploy booking-webhook
import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';

serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const payload = await req.json();
  const reservationNumber = payload?.record?.reservation_number || 'UNKNOWN';
  const status = payload?.record?.status || 'pending';

  return new Response(
    JSON.stringify({
      ok: true,
      event: 'booking_processed',
      reservationNumber,
      status,
      processedAt: new Date().toISOString(),
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});
