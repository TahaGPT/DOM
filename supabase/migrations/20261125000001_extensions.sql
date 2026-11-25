-- F1.1 — extensions used across DOM
-- postgis: geography columns + spatial queries (POIs, hazards, events)  ·  vector: AI knowledge base (F6.4)
-- pg_cron: scheduled jobs (convoy session expiry, hazard expiry, POI import)
create extension if not exists postgis with schema extensions;
create extension if not exists vector with schema extensions;
create extension if not exists pg_cron;
