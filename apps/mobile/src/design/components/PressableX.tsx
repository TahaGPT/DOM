/**
 * Pressable whose `style` may be a function of `{ pressed }` — resolved HERE and handed to Pressable as a plain style
 * object. On Android the function form was dropped by the NativeWind (css-interop) JSX wrapper, so buttons, chips,
 * the tab bar and the theme toggle rendered with no fill, border, padding or alignment. Plain objects always work.
 */
import { forwardRef, useCallback, useState, type ComponentRef } from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

export type PressableXProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
};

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
  return <Pressable ref={ref} {...rest} onPressIn={handleIn} onPressOut={handleOut} style={resolved} />;
});
