/** Expo push sender that reports how many messages Expo actually accepted (per-ticket), not how many we tried. */
export type PushMessage = { to: string; title: string; body: string; data?: Record<string, unknown>; channelId?: string; priority?: 'high' | 'normal'; sound?: 'default' | null };

export async function sendExpoPush(messages: PushMessage[], fetchImpl: typeof fetch = fetch): Promise<{ okCount: number; results: boolean[] }> {
  if (messages.length === 0) return { okCount: 0, results: [] };
  try {
    const res = await fetchImpl('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages),
    });
    if (!res.ok) return { okCount: 0, results: messages.map(() => false) };
    const out = (await res.json()) as { data?: Array<{ status?: string }> };
    const results = messages.map((_, i) => out.data?.[i]?.status === 'ok');
    return { okCount: results.filter(Boolean).length, results };
  } catch {
    return { okCount: 0, results: messages.map(() => false) };
  }
}
