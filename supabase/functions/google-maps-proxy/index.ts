// Supabase Edge Function: Secure Google Maps Places (New) & Routes API Proxy
// Deploy via: supabase functions deploy google-maps-proxy
// Set secret: supabase secrets set GOOGLE_MAPS_API_KEY="YOUR_RESTRICTED_SERVER_KEY"

const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// @ts-expect-error Deno global in Supabase Edge Functions runtime
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // @ts-expect-error Deno global in Supabase Edge Functions runtime
  const apiKey = Deno.env.get('GOOGLE_MAPS_API_KEY');
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'GOOGLE_MAPS_API_KEY secret is not configured.' }),
      { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    const body = await req.json();
    const action = body.action as string;

    if (action === 'autocomplete') {
      const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
          'X-Goog-FieldMask':
            'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat',
        },
        body: JSON.stringify({
          input: String(body.input || '').trim(),
          ...(body.sessionToken ? { sessionToken: String(body.sessionToken) } : {}),
          includedRegionCodes: ['in'],
          languageCode: 'en',
        }),
      });
      const data = await response.json();
      return new Response(JSON.stringify(data), {
        status: response.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'computeRoutes') {
      const isRoundTrip = body.tripType === 'OUTSTATION_ROUND_TRIP';
      const requestBody = {
        origin: body.origin,
        destination: isRoundTrip ? body.origin : body.destination,
        ...(isRoundTrip ? { intermediates: [body.destination] } : {}),
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
        extraComputations: ['TOLLS'],
        units: 'METRIC',
        languageCode: 'en-IN',
        regionCode: 'IN',
      };

      const response = await fetch(
        'https://routes.googleapis.com/directions/v2:computeRoutes',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
            'X-Goog-FieldMask':
              'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.viewport,routes.travelAdvisory.tollInfo,routes.legs.startLocation,routes.legs.endLocation',
          },
          body: JSON.stringify(requestBody),
        }
      );
      const data = await response.json();
      return new Response(JSON.stringify(data), {
        status: response.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unsupported action.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Proxy error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
