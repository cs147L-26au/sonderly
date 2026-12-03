import { SettingsInfoScreen } from "../../../screens/SettingsInfoScreen";

export default function AboutSonderlyScreen() {
  return (
    <SettingsInfoScreen title="About Sonderly" sections={[
      { text: "Sonderly is a place to share short audio stories about the people, places, and traditions that shape us. Each story becomes a star in its storyteller’s galaxy." },
      { text: "Follow your curiosity, hear someone tell a story in their own voice, or add a piece of your own experience. Sonderly began as a Stanford CS147 and CS147L project." },
    ]} />
  );
}
