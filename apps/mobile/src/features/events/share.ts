/**
 * Share links (F4.2). With the live site deployed, links are https://<live>/r/<CODE>: WhatsApp shows a rich preview
 * (title, time, cover) and people without the app see the ride and how to get DOM. Without it, the app's own
 * dom://r/<CODE> link is used.
 */
import { config } from '@/lib/env';

export const shareUrl = (code: string) => (config.liveBaseUrl ? `${config.liveBaseUrl}/r/${encodeURIComponent(code)}` : `dom://r/${encodeURIComponent(code)}`);
