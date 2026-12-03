import { SettingsInfoScreen } from "../../../screens/SettingsInfoScreen";

export default function PrivacyPolicyScreen() {
  return (
    <SettingsInfoScreen title="Privacy Policy" sections={[
      { heading: "Account and settings", text: "Supabase handles sign-in and stores your profile, saved stories, and language preferences. Other signed-in members can see your username. Your email, bookmarks, and language preferences are private." },
      { heading: "What you share", text: "Other signed-in members can see stories and replies you share, including recordings, photos, and transcripts attached to them. Share only what you’re comfortable making visible to other members." },
      { heading: "Transcripts", text: "Sonderly sends audio to Groq to generate transcripts for shared stories and voice replies." },
    ]} />
  );
}
