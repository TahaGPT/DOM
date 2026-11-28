import {
  applyStatusUpdate,
  initialLadder,
  isMonotonicAdvance,
  statusLabel,
} from '../statusLadder';

describe('statusLadder', () => {
  describe('isMonotonicAdvance', () => {
    it('advances sending → sent', () => {
      expect(isMonotonicAdvance('sending', 'sent')).toBe(true);
    });
    it('advances sent → delivered', () => {
      expect(isMonotonicAdvance('sent', 'delivered')).toBe(true);
    });
    it('advances delivered → seen', () => {
      expect(isMonotonicAdvance('delivered', 'seen')).toBe(true);
    });
    it('advances seen → replied', () => {
      expect(isMonotonicAdvance('seen', 'replied')).toBe(true);
    });
    it('does not go backwards: sent → sending', () => {
      expect(isMonotonicAdvance('sent', 'sending')).toBe(false);
    });
    it('does not go backwards: delivered → sent', () => {
      expect(isMonotonicAdvance('delivered', 'sent')).toBe(false);
    });
    it('allows failed from sending', () => {
      expect(isMonotonicAdvance('sending', 'failed')).toBe(true);
    });
  });

  describe('applyStatusUpdate', () => {
    it('advances ladder monotonically', () => {
      let ladder = initialLadder();
      ladder = applyStatusUpdate(ladder, 'sent', 1000);
      expect(ladder.current).toBe('sent');
      expect(ladder.steps.sent).toBe(1000);

      ladder = applyStatusUpdate(ladder, 'delivered', 2000);
      expect(ladder.current).toBe('delivered');

      // Trying to go back to sent — no-op
      ladder = applyStatusUpdate(ladder, 'sent', 3000);
      expect(ladder.current).toBe('delivered');
    });

    it('records seen timestamp and does not overwrite it', () => {
      let ladder = initialLadder();
      ladder = applyStatusUpdate(ladder, 'sent', 1000);
      ladder = applyStatusUpdate(ladder, 'delivered', 2000);
      ladder = applyStatusUpdate(ladder, 'seen', 3000);
      expect(ladder.steps.seen).toBe(3000);

      // Applying seen again does not change timestamp
      ladder = applyStatusUpdate(ladder, 'seen', 4000);
      expect(ladder.steps.seen).toBe(3000);
    });

    it('marks failed only from sending', () => {
      let ladder = initialLadder();
      ladder = applyStatusUpdate(ladder, 'failed');
      expect(ladder.failed).toBe(true);
      expect(ladder.current).toBe('failed');
    });

    it('does not mark failed if already past sending', () => {
      let ladder = initialLadder();
      ladder = applyStatusUpdate(ladder, 'sent', 1000);
      ladder = applyStatusUpdate(ladder, 'failed');
      // Should NOT go to failed — was already past sending
      expect(ladder.current).toBe('sent');
      expect(ladder.failed).toBe(false);
    });
  });

  describe('statusLabel', () => {
    it('shows time for seen', () => {
      // 14:35 UTC = 14h 35m
      const ts = new Date(2026, 10, 29, 14, 35, 0).getTime();
      expect(statusLabel('seen', ts)).toMatch(/Seen 14:35/);
    });

    it('shows Seen without time when no timestamp', () => {
      expect(statusLabel('seen')).toBe('Seen');
    });

    it('returns correct labels', () => {
      expect(statusLabel('sending')).toBe('Sending…');
      expect(statusLabel('sent')).toBe('Sent');
      expect(statusLabel('delivered')).toBe('Delivered');
      expect(statusLabel('replied')).toBe('Replied');
      expect(statusLabel('failed')).toBe('Failed');
    });
  });
});

