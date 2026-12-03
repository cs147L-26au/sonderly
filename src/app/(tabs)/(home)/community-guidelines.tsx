import { SettingsInfoScreen } from "../../../screens/SettingsInfoScreen";

export default function CommunityGuidelinesScreen() {
  return (
    <SettingsInfoScreen title="Community Guidelines" sections={[
      { heading: "Speak from your own experience", text: "Share what a tradition, place, or community means to you. Let other storytellers describe their experiences in their own words." },
      { heading: "Listen with care", text: "Ask genuine questions and respond respectfully. Harassment, threats, hate speech, and demeaning stereotypes have no place here." },
      { heading: "Protect people’s privacy", text: "Get permission before sharing someone else’s voice, photo, or personal details. Share only recordings and photos you have permission to post." },
    ]} />
  );
}
