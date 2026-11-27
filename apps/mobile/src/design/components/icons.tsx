/**
 * Icons (F0.3). Semantic names → Lucide glyphs, so a meaning always has the same icon everywhere (N4 consistency).
 * Icons never stand alone for actions/status: pair them with text (recognition over recall, N6), or give icon-only
 * buttons an accessibilityLabel (IconButton enforces it). Decorative by default (hidden from screen readers).
 */
import {
  Bike,
  Check,
  ChevronRight,
  CircleAlert,
  CircleDot,
  Fuel,
  HardHat,
  Hospital,
  Info,
  MapPin,
  Motorbike,
  Octagon,
  PlugZap,
  Plus,
  Radio,
  Route,
  ShieldCheck,
  TriangleAlert,
  Undo2,
  Users,
  WifiOff,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '../theme';

export const ICONS = {
  // domain (moto) icons
  fuel: Fuel,
  mechanic: Wrench,
  tyre: CircleDot,
  ev: PlugZap,
  hospital: Hospital,
  convoy: Users,
  route: Route,
  helmet: HardHat,
  bike: Motorbike,
  bicycle: Bike,
  location: MapPin,
  sos: Octagon,
  // ui / status
  check: Check,
  close: X,
  alert: TriangleAlert,
  error: CircleAlert,
  info: Info,
  undo: Undo2,
  offline: WifiOff,
  live: Radio,
  safe: ShieldCheck,
  add: Plus,
  chevron: ChevronRight,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24, color, strokeWidth = 2 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const { colors } = useTheme();
  const Glyph = ICONS[name];
  return <Glyph size={size} color={color ?? colors.text1} strokeWidth={strokeWidth} accessible={false} importantForAccessibility="no" />;
}
