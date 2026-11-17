import { Text, TextInput, View, type TextInputProps } from "react-native";

import { colors } from "../constants/colors";
import { minTouchTarget, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";

type Props = TextInputProps & {
  label: string;
  /** Shown under the field: a hint, an error (`error`) or a confirmation (`valid`). */
  message?: string | null;
  /** The input has a problem: message turns red. */
  error?: boolean;
  /** The input is valid: message turns Daffodil yellow. */
  valid?: boolean;
  /** Text shown before the input, e.g. "@" for usernames. */
  prefix?: string;
};

/** Labeled text field for forms, on a Plum background. */
export function TextField({ label, message, error, valid, prefix, style, ...inputProps }: Props) {
  const messageColor = error ? colors.red : valid ? colors.daffodil : colors.blush;

  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[typography.body, { fontFamily: fonts.semiBold }]}>{label}</Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: colors.white,
          borderRadius: radius.sm,
          paddingHorizontal: spacing.md,
          minHeight: minTouchTarget + 4,
          borderWidth: 2,
          borderColor: error ? colors.red : colors.white,
        }}
      >
        {prefix && <Text style={[typography.body, { color: colors.dusk }]}>{prefix}</Text>}
        <TextInput
          placeholderTextColor={colors.dusk}
          accessibilityLabel={label}
          style={[
            {
              flex: 1,
              alignSelf: "stretch",
              // Body font and size, but no lineHeight: on iOS a lineHeight on a
              // one-line input pushes the text down and clips its bottom.
              fontSize: typography.body.fontSize,
              fontFamily: typography.body.fontFamily,
              letterSpacing: typography.body.letterSpacing,
              color: colors.spaceGray,
              paddingVertical: 0,
              textAlignVertical: "center", // Android
              includeFontPadding: false, // Android
            },
            style,
          ]}
          {...inputProps}
        />
      </View>
      {message ? (
        <Text style={[typography.body, { color: messageColor }]}>{message}</Text>
      ) : null}
    </View>
  );
}
