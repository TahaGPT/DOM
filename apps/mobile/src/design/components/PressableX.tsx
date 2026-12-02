/**
 * Pressable whose `style` may be a function of `{ pressed }` — resolved HERE and handed to Pressable as a plain style
 * object. On Android the function form was dropped by the NativeWind (css-interop) JSX wrapper, so buttons, chips,
 * the tab bar and the theme toggle rendered with no fill, border, padding or alignment. Plain objects always work.
 */
import { forwardRef, useCallback, useState, type ComponentRef } from 'react';
import { Platform, Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

export type PressableXProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
};

/**
 * react-native-web 0.21 no longer turns `accessibilityState` into aria attributes, so on the web build a selected radio, a
 * checked switch or a selected tab announced no state at all (found by the axe scan, F8.2). The state is passed as the aria
 * attribute that is VALID for the element's role (aria-checked on radios and switches, aria-selected only on tabs and options,
 * aria-pressed on toggle buttons): a wrong attribute is its own violation. Web only; on a phone `accessibilityState` is used as before.
 */
const CHECKED_ROLES = ['radio', 'checkbox', 'switch', 'menuitemcheckbox'];
const SELECTED_ROLES = ['tab', 'option', 'row', 'gridcell', 'treeitem'];

export function ariaFromState(s: PressableProps['accessibilityState'], role?: string, web: boolean = Platform.OS === 'web'): Record<string, boolean> {
  if (!web || !s) return {};
  const out: Record<string, boolean> = {};
  const on = typeof s.checked === 'boolean' ? s.checked : s.selected;
  if (role && CHECKED_ROLES.includes(role)) {
    if (on !== undefined) out['aria-checked'] = on;
  } else if (role && SELECTED_ROLES.includes(role)) {
    if (s.selected !== undefined) out['aria-selected'] = s.selected;
  } else if (role === 'button' && on !== undefined) {
    out['aria-pressed'] = on;
  }
  if (s.disabled !== undefined) out['aria-disabled'] = s.disabled;
  if (s.expanded !== undefined) out['aria-expanded'] = s.expanded;
  if (s.busy !== undefined) out['aria-busy'] = s.busy;
  return out;
}

export const PressableX = forwardRef<ComponentRef<typeof Pressable>, PressableXProps>(function PressableX(
  { style, onPressIn, onPressOut, ...rest },
  ref,
) {
  const [pressed, setPressed] = useState(false);
  const handleIn = useCallback(
    (e: GestureResponderEvent) => {
      setPressed(true);
      onPressIn?.(e);
    },
    [onPressIn],
  );
  const handleOut = useCallback(
    (e: GestureResponderEvent) => {
      setPressed(false);
      onPressOut?.(e);
    },
    [onPressOut],
  );
  const resolved = typeof style === 'function' ? style({ pressed }) : style;
  return <Pressable ref={ref} {...ariaFromState(rest.accessibilityState, rest.accessibilityRole)} {...rest} onPressIn={handleIn} onPressOut={handleOut} style={resolved} />;
});
