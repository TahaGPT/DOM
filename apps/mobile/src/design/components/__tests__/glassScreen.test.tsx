import { Text } from 'react-native';
import { renderUI } from '@test/render';
import { GlassBackdrop, GlassScreen } from '../../glass';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});

type N = { type?: string; props?: Record<string, unknown>; children?: (N | string)[] | null };
/** finds a node in the rendered tree by testID or by text (the tree is checked directly, so hidden-from-screen-reader nodes can be inspected) */
function find(n: N | N[] | string | null | undefined, pred: (n: N) => boolean): N | null {
  if (!n || typeof n === 'string') return null;
  if (Array.isArray(n)) { for (const x of n) { const r = find(x, pred); if (r) return r; } return null; }
  if (pred(n)) return n;
  for (const c of n.children ?? []) { const r = find(c, pred); if (r) return r; }
  return null;
}
const asTree = (r: { toJSON: () => unknown }) => r.toJSON() as N | N[];

describe('GlassScreen', () => {
  it('with glass off it is a plain screen: content only, no picture', async () => {
    const r = await renderUI(<GlassScreen testID="s"><Text>hello</Text></GlassScreen>);
    const tree = () => asTree(r);
    expect(find(tree(), (n) => n.props?.testID === 's')).not.toBeNull();
    expect(find(tree(), (n) => (n.children ?? []).includes('hello'))).not.toBeNull();
    expect(find(tree(), (n) => n.props?.testID === 'glass-backdrop')).toBeNull();
  });
});

describe('glass backdrop is invisible to assistive tech', () => {
  it('is hidden from screen readers and takes no touches', async () => {
    const r = await renderUI(<GlassBackdrop />);
    const tree = () => asTree(r);
    const b = find(tree(), (n) => n.props?.testID === 'glass-backdrop')!;
    expect(b).not.toBeNull();
    expect(b.props!.pointerEvents).toBe('none');
    expect(b.props!.accessibilityElementsHidden).toBe(true);
    expect(b.props!.importantForAccessibility).toBe('no-hide-descendants');
  });
});
