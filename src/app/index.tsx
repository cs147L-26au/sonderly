import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { CheckIcon } from "../components/icons";
import { colors } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import { ensureSignedIn } from "../lib/supabase";

// Temporary screen: checks the Supabase connection (Chunk 0).
export default function HomeScreen() {
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ensureSignedIn()
      .then((id) => {
        console.log("Signed in to Supabase as", id);
        setUserId(id);
      })
      .catch((e: Error) => {
        console.warn(e.message);
        setError(e.message);
      });
  }, []);

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
        padding: spacing.md,
        backgroundColor: colors.white,
      }}
    >
      {userId && <CheckIcon color={colors.dusk} />}
      <Text style={typography.h3}>
        {error ? "Not connected" : userId ? "Connected to Supabase" : "Connecting…"}
      </Text>
      {(error || userId) && (
        <Text style={[typography.body, { textAlign: "center", color: error ? colors.red : colors.dusk }]}>
          {error ?? `User id: ${userId}`}
        </Text>
      )}
    </View>
  );
}
