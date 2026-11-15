import { ComingSoon } from "../../components/ComingSoon";
import { NotificationIcon } from "../../components/icons";

// Sprint 3 (Journey C). Opened from the bell in the Your Stories header, not the tab bar.
export default function ActivityScreen() {
  return (
    <ComingSoon
      icon={NotificationIcon}
      title="Activity is coming soon"
      message="Reactions, questions and responses to your stories will show up here."
    />
  );
}
