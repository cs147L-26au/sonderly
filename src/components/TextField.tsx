import { Text, TextInput, View, type TextInputProps } from "react-native";

import { AlertIcon, CheckIcon } from "./icons";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";

type Props = TextInputProps & {
  label: string;
  /** Shown under the field: a hint, an error (`error`) or a confirmation (`valid`). */
  message?: string | null;
  /** The input has a problem: alert icon, Daffodil message and a thick Daffodil border. */
  error?: boolean;
  /** The input is valid: check mark next to the message. */
  valid?: boolean;
  /** Text shown before the input, e.g. "@" for usernames. */
  prefix?: string;
};

const MESSAGE_ICON = iconSize.sm - 4;

/**
 * Labeled text field for forms, on a Plum background.
 *
 * Its states never rely on color alone, so they read the same with color
 * blindness or in grayscale:
 * - hint: plain, muted white text
 * - error: an alert icon in the field and before the message, the message in
 *   Daffodil (11.7:1 on Plum), and a thicker border
 * - valid: a check mark before the message
 * Only white and Daffodil are used, so there's no red-on-purple.
 */
export function TextField({ label, message, error, valid, prefix, style, ...inputProps }: Props) {
  const messageColor = error ? colors.daffodil : valid ? colors.white : colors.mutedText;

  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[typography.body, { fontFamily: fonts.semiBold }]}>{label}</Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.xs,
          backgroundColor: colors.white,
          borderRadius: radius.sm,
          paddingHorizontal: spacing.md,
          minHeight: minTouchTarget + 4,
          // Always 3 wide so the field doesn't shift; only visible on error
          // (white on the white field otherwise).
          borderWidth: 3,
          borderColor: error ? colors.daffodil : colors.white,
        }}
      >
        {prefix && <Text style={[typography.body, { color: colors.dusk }]}>{prefix}</Text>}
        <TextInput
          placeholderTextColor={colors.dusk}
          accessibilityLabel={label}
          // Screen readers hear the problem with the field, not just its name.
          accessibilityHint={error && message ? `Error: ${message}` : undefined}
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
        {error && (
          // Plum, since Daffodil wouldn't show on the white field.
          <AlertIcon
            size={iconSize.sm}
            color={colors.plum}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        )}
      </View>
      {message ? (
        <View
          style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.xs }}
          accessible
          accessibilityLabel={error ? `Error: ${message}` : message}
          accessibilityLiveRegion={error ? "polite" : "none"}
        >
          {(error || valid) && (
            // Nudged down to sit on the first line of text.
            <View style={{ paddingTop: (typography.body.lineHeight - MESSAGE_ICON) / 2 }}>
              {error ? (
                <AlertIcon size={MESSAGE_ICON} color={colors.daffodil} strokeWidth={2.5} />
              ) : (
                <CheckIcon size={MESSAGE_ICON} color={colors.white} strokeWidth={3} />
              )}
            </View>
          )}
          <Text
            style={[typography.body, { flex: 1, color: messageColor }, error ? { fontFamily: fonts.semiBold } : null]}
          >
            {message}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
