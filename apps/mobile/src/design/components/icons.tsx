/**
 * Icons (F0.3). Semantic names → Lucide glyphs, so a meaning always has the same icon everywhere (N4 consistency).
 * Icons never stand alone for actions/status: pair them with text (recognition over recall, N6), or give icon-only
 * buttons an accessibilityLabel (IconButton enforces it). Decorative by default (hidden from screen readers).
 * `tyre` is a custom glyph (Lucide has no tyre): tread band + hub, same 24-grid stroke style.
 */
import type { ComponentType } from 'react';
import Svg, { Circle, Line } from 'react-native-svg';
import {
  ArrowUpDown,
  Bell,
  Bike,
  Bookmark,
  Check,
  ChevronRight,
  CircleAlert,
  Fuel,
  HardHat,
  Home,
  Hospital,
  Info,
  ALargeSmall,
  Layers,
  LocateFixed,
  Moon,
  Pencil,
  Settings,
  Search,
  Sun,
  MapPin,
  Motorbike,
  Mountain,
  Octagon,
  PlugZap,
  Plus,
  Radio,
  Route,
  ShieldCheck,
  TriangleAlert,
  Undo2,
  User,
  Users,
  WifiOff,
  Wrench,
  X,
  Minus,
  Calendar,
  Clock,
  Eye,
  EyeOff,
  Phone,
} from 'lucide-react-native';
import { useTheme } from '../theme';

export const ICONS = {
  // domain (moto) icons
  fuel: Fuel,
  mechanic: Wrench,
  tyre: TyreIcon,
  ev: PlugZap,
  hospital: Hospital,
  convoy: Users,
  route: Route,
  helmet: HardHat,
  bike: Motorbike,
  bicycle: Bike,
  location: MapPin,
  locate: LocateFixed,
  layers: Layers,
  bookmark: Bookmark,
  search: Search,
  pencil: Pencil,
  mountain: Mountain,
  sos: Octagon,
  // ui / status
  home: Home,
  bell: Bell,
  user: User,
  settings: Settings,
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
  swap: ArrowUpDown,
  minus: Minus,
  calendar: Calendar,
  clock: Clock,
  eye: Eye,
  eyeOff: EyeOff,
  phone: Phone,
  chevron: ChevronRight,
  themeDark: Moon,
  themeLight: Sun,
  textSize: ALargeSmall,
} satisfies Record<string, ComponentType<GlyphProps>>;

type GlyphProps = { size?: number; color?: string; strokeWidth?: number; accessible?: boolean; importantForAccessibility?: 'no' };

/**
 * Custom tyre: a rubber band (outer + inner wall) crossed by 8 tread grooves, around a solid hub. Chosen over a
 * spoked/treaded-edge version, which read as a gear or ship's wheel at chip size (16 px). Stroke-only → works on any bg.
 */
export function TyreIcon({ size = 24, color = 'currentColor', strokeWidth = 2 }: GlyphProps) {
  const grooves = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    return { x1: 12 + Math.cos(a) * 7, y1: 12 + Math.sin(a) * 7, x2: 12 + Math.cos(a) * 9, y2: 12 + Math.sin(a) * 9 };
  });
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Circle cx={12} cy={12} r={10} stroke={color} strokeWidth={strokeWidth} fill="none" />
      <Circle cx={12} cy={12} r={6} stroke={color} strokeWidth={strokeWidth} fill="none" />
      <Circle cx={12} cy={12} r={2} fill={color} />
      {grooves.map((g, i) => (
        <Line key={i} {...g} stroke={color} strokeWidth={strokeWidth * 0.8} strokeLinecap="round" />
      ))}
    </Svg>
  );
}

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24, color, strokeWidth = 2 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const { colors } = useTheme();
  const Glyph = ICONS[name];
  return <Glyph size={size} color={color ?? colors.text1} strokeWidth={strokeWidth} accessible={false} importantForAccessibility="no" />;
}
