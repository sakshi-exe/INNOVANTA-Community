import { handleSendSmsHookRequest } from './smsHook.ts'

Deno.serve(async (request) => {
  const result = await handleSendSmsHookRequest(request, {
    env: (key) => Deno.env.get(key),
  })

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (result.retryAfter) {
    headers['retry-after'] = result.retryAfter
  }

  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers,
  })
})
