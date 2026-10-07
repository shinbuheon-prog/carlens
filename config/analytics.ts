import { EVENT_NAME } from '@carlens/schemas';

// Values from docs/00_DECISIONS.md §8 (key in each comment).
export const ANALYTICS = {
  EVENTS: EVENT_NAME, // EVENTS
  SESSION_COOKIE_MAX_AGE_DAYS: 365, // SESSION_ID: 익명 UUID 쿠키, 1년
  EVENT_RETENTION_MONTHS: 13, // EVENT_RETENTION_MONTHS
  RATE_LIMIT_PER_IP_PER_MINUTE: 60, // EVENT_RATE_LIMIT: IP당 60/min
  RATE_LIMIT_PER_SESSION_PER_HOUR: 300, // EVENT_RATE_LIMIT: 세션당 300/시간
  CROSS_ORIGIN_EVENT_ORIGIN: 'https://chagugyeong.lovable.app', // LOVABLE_EVENT_EXCEPTION (D-121): the only cross-origin sender
  CROSS_ORIGIN_CHANNEL_REF: 'lovable', // LOVABLE_EVENT_EXCEPTION (D-121): channel_ref recorded for that origin
} as const;
