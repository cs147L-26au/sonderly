import { ComingSoon } from "../../components/ComingSoon";
import { SaveIcon } from "../../components/icons";

// Opened from the bookmark in the Your Stories header, not the tab bar.
export default function SavedScreen() {
  return (
    <ComingSoon
      icon={SaveIcon}
      title="Saved stories are coming soon"
      message="Stories you bookmark will show up here."
    />
  );
}
