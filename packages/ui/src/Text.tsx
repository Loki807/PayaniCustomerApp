import { StyleSheet, Text as NativeText, type TextProps as NativeTextProps } from 'react-native';

import { colors, fontSize } from './theme';

export type TextVariant = 'heading' | 'title' | 'body' | 'label' | 'small' | 'caption';

export interface TextProps extends NativeTextProps {
  variant?: TextVariant;
  muted?: boolean;
  color?: string;
  center?: boolean;
}

/** Text in Payani's type scale. Tamil and Sinhala need the extra line height. */
export function Text({ variant = 'body', muted, color, center, style, ...props }: TextProps) {
  return (
    <NativeText
      {...props}
      style={[
        styles[variant],
        muted && styles.muted,
        color !== undefined && { color },
        center && styles.center,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: fontSize.heading, lineHeight: 36, fontWeight: '700', color: colors.text },
  title: { fontSize: fontSize.title, lineHeight: 28, fontWeight: '600', color: colors.text },
  body: { fontSize: fontSize.body, lineHeight: 24, color: colors.text },
  label: { fontSize: fontSize.small, lineHeight: 20, fontWeight: '600', color: colors.text },
  small: { fontSize: fontSize.small, lineHeight: 20, color: colors.text },
  caption: { fontSize: fontSize.caption, lineHeight: 18, color: colors.textMuted },
  muted: { color: colors.textMuted },
  center: { textAlign: 'center' },
});
