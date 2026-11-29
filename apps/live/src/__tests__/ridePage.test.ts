import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderRidePage, describe, type ShareCard } from '../ridePage.ts';

const card: ShareCard = {
  title: 'Murree <Breakfast> Run',
  starts_at: '2026-12-05T02:00:00Z',
  meet_label: 'Zero Point, G-7',
  dest_label: 'Murree',
  distance_m: 55000,
  cover_path: null,
  cover_preset: 'dusk',
  status: 'published',
  share_code: 'KX7P3M',
};

test('the link preview shows title, Pakistan time, meeting point and distance', () => {
  assert.equal(describe(card), 'Sat 5 Dec, 07:00 · Meet: Zero Point, G-7 · To Murree · 55 km');
  const html = renderRidePage({ card, code: 'KX7P3M', origin: 'https://dom.example', supabaseUrl: 'https://p.supabase.co', testMode: false });
  assert.match(html, /<meta property="og:title" content="Murree &lt;Breakfast&gt; Run">/);
  assert.match(html, /og:image" content="https:\/\/dom.example\/og-default.png"/);
  assert.match(html, /href="dom:\/\/r\/KX7P3M"/);
  assert.doesNotMatch(html, /<Breakfast>/, 'database text is escaped');
  assert.doesNotMatch(html, /TEST/);
});

test('uploaded covers become the preview image; unknown codes get a 404 page; test builds are labelled', () => {
  const html = renderRidePage({ card: { ...card, cover_path: 'u1/abc.jpg' }, code: 'KX7P3M', origin: 'https://d', supabaseUrl: 'https://p.supabase.co', testMode: true });
  assert.match(html, /og:image" content="https:\/\/p.supabase.co\/storage\/v1\/object\/public\/covers\/u1\/abc.jpg"/);
  assert.match(html, /TEST — not a real ride/);
  assert.match(renderRidePage({ card: null, code: 'ZZZZZZ', origin: 'https://d', supabaseUrl: '', testMode: false }), /Ride not found/);
});
