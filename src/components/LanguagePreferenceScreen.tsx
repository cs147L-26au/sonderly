import { useNavigation, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";

import { colors } from "../constants/colors";
import { languageName, languages } from "../constants/languages";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import { getUserPreferences, updateUserPreferences } from "../data/userPreferences";
import { useUserId } from "../lib/auth";
import { useUnsavedSettings } from "../lib/useUnsavedSettings";
import { Breadcrumbs } from "./Breadcrumbs";
import { SearchBar } from "./FilterChips";
import { FormError } from "./FormError";
import { IconButton } from "./IconButton";
import { BackIcon, CheckIcon } from "./icons";
import { PrimaryButton } from "./PrimaryButton";
import { ScreenHeader } from "./ScreenHeader";
import { SkyBackground } from "./SkyBackground";

export function LanguagePreferenceScreen({ multiple = false }: { multiple?: boolean }) {
  const title = multiple ? "Languages" : "Transcripts";
  const router = useRouter();
  const navigation = useNavigation();
  const userId = useUserId();
  const [initial, setInitial] = useState<string[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let active = true;
    getUserPreferences(userId)
      .then((preferences) => {
        if (!active) return;
        const transcript = preferences.preferred_transcript_language;
        const values = multiple ? preferences.languages_understood : transcript ? [transcript] : [];
        const tags = [...new Set(values)];
        setInitial(tags);
        setSelected(tags);
      })
      .catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [userId, multiple, loadAttempt]);

  const changed = initial !== null && (
    initial.length !== selected.length || selected.some((tag) => !initial.includes(tag))
  );

  const allowBack = useUnsavedSettings(changed, saving, () => setSelected(initial ?? []));

  const save = async () => {
    if (!changed || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      await updateUserPreferences(userId, multiple
        ? { languages_understood: selected }
        : { preferred_transcript_language: selected[0] ?? null });
      setInitial(selected);
      setSaving(false);
      if (navigation.isFocused()) {
        allowBack();
        router.back();
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // Keep previously stored tags available even if they aren't in the current picker catalog.
  const options = [...new Set([...Object.keys(languages), ...(initial ?? [])])]
    .sort((a, b) => languageName(a).localeCompare(languageName(b)));
  if (!multiple) options.unshift("");
  const nameFor = (tag: string) => tag ? languageName(tag) : "No preference";
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const results = options.filter((tag) => nameFor(tag).toLocaleLowerCase().includes(normalizedQuery));

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <SkyBackground />
      <ScreenHeader
        title={title}
        crumb={multiple ? "Languages you understand" : "Transcript language"}
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
      />
      <Breadcrumbs />
      {initial ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <SearchBar value={query} onChangeText={setQuery} placeholder="Search languages" />
          <ScrollView
            contentContainerStyle={{ padding: spacing.md, gap: spacing.xs }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <Text style={[typography.bodySmall, { color: colors.mutedText }]}>
              {multiple ? "Select all the languages you understand." : "Choose your preferred language for transcripts."}
            </Text>
            {results.length === 0 && <Text accessibilityLiveRegion="polite" style={typography.bodySmall}>No languages found.</Text>}
            {results.map((tag) => {
              const checked = tag ? selected.includes(tag) : selected.length === 0;
              return (
                <Pressable
                  key={tag}
                  accessibilityRole={multiple ? "checkbox" : "radio"}
                  accessibilityState={{ checked, disabled: saving }}
                  disabled={saving}
                  onPress={() => {
                    setSaveError("");
                    setSelected((current) => {
                      if (!multiple) return tag ? [tag] : [];
                      return current.includes(tag)
                        ? current.filter((value) => value !== tag)
                        : [...current, tag];
                    });
                  }}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.xs,
                    minHeight: minTouchTarget,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                    borderRadius: radius.md,
                    backgroundColor: colors.card,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text style={[typography.bodySmall, { flex: 1 }]}>{nameFor(tag)}</Text>
                  {checked && (
                    <CheckIcon size={iconSize.sm} color={colors.daffodil} accessibilityElementsHidden importantForAccessibility="no" />
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ padding: spacing.md, gap: spacing.xs }}>
            {saveError ? <FormError message={saveError} /> : null}
            <PrimaryButton label="Save" onPress={save} loading={saving} disabled={!changed} />
          </View>
        </KeyboardAvoidingView>
      ) : (
        <View style={{ padding: spacing.md, gap: spacing.sm }}>
          {loadFailed ? (
            <>
              <FormError message="Couldn't load your language preferences." />
              <PrimaryButton label="Try again" onPress={() => {
                setLoadFailed(false);
                setLoadAttempt((attempt) => attempt + 1);
              }} />
            </>
          ) : (
            <ActivityIndicator accessibilityLabel="Loading language preferences" color={colors.daffodil} />
          )}
        </View>
      )}
    </View>
  );
}
