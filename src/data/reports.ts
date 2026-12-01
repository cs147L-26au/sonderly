import { supabase } from "../lib/supabase";

// Reporting someone else's story or galaxy. Reports are anonymous: the
// reported person never sees who reported them. The team reviews them in the
// Supabase dashboard (reports_to_review). A story you report is hidden from
// you right away (see supabase/migrations/20261201170000_reports.sql).
// Once 3 different people have reported someone, everything they post is
// hidden from everyone else, though it all still looks normal to them
// (supabase/migrations/20261201180000_hide_reported_users.sql).

export type ReportReason =
  | "bullying"
  | "hate"
  | "violence"
  | "self_harm"
  | "sexual"
  | "false_info"
  | "spam"
  | "private_info"
  | "other";

/** The reasons, in the order the report pop-up lists them. */
export const REPORT_REASONS: { value: ReportReason; label: string; description: string }[] = [
  {
    value: "bullying",
    label: "Bullying or harassment",
    description: "Insulting, shaming or threatening someone, or encouraging others to.",
  },
  {
    value: "hate",
    label: "Hate speech or symbols",
    description: "Attacking people for their race, ethnicity, religion, disability, gender, sexual orientation or other identity.",
  },
  {
    value: "violence",
    label: "Violence or threats",
    description: "Threatening to hurt someone, or showing or praising violence.",
  },
  {
    value: "self_harm",
    label: "Suicide or self-harm",
    description: "Someone may be thinking about hurting themselves, or self-harm is encouraged.",
  },
  {
    value: "sexual",
    label: "Nudity or sexual content",
    description: "Sexual photos or talk, or anything sexual involving a minor.",
  },
  {
    value: "false_info",
    label: "False information",
    description: "Misleading claims about health, safety, elections or other things that could cause harm.",
  },
  {
    value: "spam",
    label: "Scam or spam",
    description: "Ads, fake giveaways, links to scams, or posting the same thing over and over.",
  },
  {
    value: "private_info",
    label: "Sharing private information",
    description: "Someone's address, phone number, private photos or other details without their permission.",
  },
  {
    value: "other",
    label: "Something else",
    description: "Tell us what's wrong in a few words.",
  },
];

/** Most characters allowed in a report's details (matches the database). */
export const REPORT_DETAILS_MAX = 500;

export type ReportTarget =
  | { kind: "story"; storyId: string; authorId: string; authorUsername: string }
  | { kind: "galaxy"; userId: string; username: string };

/** Sends a report as the signed-in user. */
export async function submitReport(
  reporterId: string,
  target: ReportTarget,
  reason: ReportReason,
  details?: string,
): Promise<void> {
  const trimmed = details?.trim();
  const { error } = await supabase.from("reports").insert({
    reporter_id: reporterId,
    // For a story, the database fills this in from the story too.
    reported_user_id: target.kind === "story" ? target.authorId : target.userId,
    story_id: target.kind === "story" ? target.storyId : null,
    reason,
    details: trimmed ? trimmed : null,
  });
  if (error) throw new Error(`Couldn't send your report: ${error.message}`);
}
