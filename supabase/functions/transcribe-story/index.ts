// Transcribes one story: downloads its recording, sends it to Groq Whisper,
// and saves the text on the story, plus its timed segments (when each phrase
// starts and ends) so the app can highlight the line being said.
//
// Also transcribes one voice comment (or voice reply): send `comment_id`
// instead of `story_id`. Same steps, from the comment-audio bucket, saving
// `transcript` and `transcript_status` on the comment (no segments). See
// supabase/migrations/..._comment_transcripts.sql.
//
// Who can call it:
// - the database (the trigger in supabase/migrations), using the project's
//   secret key in the `apikey` header. This is how every new story gets
//   transcribed.
// - a signed-in user, for their own story (or voice comment) only.
//
// Deploy with the platform's JWT check off (see supabase/config.toml), so the
// secret-key call gets through. withSupabase still checks every caller.
//
// It never overwrites a transcript someone fixed by hand (transcript_edited_at
// is set; see supabase/migrations/..._edit_transcripts.sql), even if they
// saved it while this was still running.
//
// Review: a story waiting for review (review_status "pending", i.e. posted
// with a brand-new prompt someone wrote; see
// supabase/migrations/..._story_review.sql) is checked by an AI safety model
// right after it's transcribed (reviewStory, below). Clearly safe stories
// become "approved" and everyone can see them; anything flagged, or that
// can't be checked (no transcript, the check failed), becomes "flagged" for a
// person on the team. The AI never approves without a transcript and never
// rejects.
//
// If transcription fails, the story is marked "failed" so the app can say a
// transcript isn't available instead of "coming soon" forever. The exception
// is re-transcribing a story that already has a transcript (to add segments,
// see public.backfill_transcript_segments()): a failure then leaves it as is.
import { withSupabase } from "npm:@supabase/server@1";

export default {
  fetch: withSupabase({ auth: ["user", "secret"] }, async (req, ctx) => {
    let storyId: string | null = null;
    /** Already had a transcript (we're only adding segments), so a failure shouldn't mark it "failed". */
    let hadTranscript = false;
    /** Waiting for review: check it once there's a transcript (or flag it if there won't be one). */
    let needsReview = false;

    try {
      const { story_id, comment_id } = await req.json();

      if (comment_id) {
        return await transcribeComment(comment_id, ctx);
      }
      if (!story_id) {
        return Response.json({ error: "Missing story_id or comment_id" }, { status: 400 });
      }

      // 1. Find the story in the database
      const { data: story, error: storyError } = await ctx.supabaseAdmin
        .from("stories")
        .select("id, audio_path, author_id, transcript_status, transcript_segments, transcript_edited_at, review_status")
        .eq("id", story_id)
        .maybeSingle();

      if (storyError) {
        throw new Error(`Could not find story: ${storyError.message}`);
      }
      if (!story) {
        return Response.json({ error: "Story not found" }, { status: 404 });
      }

      // A signed-in user can only transcribe their own story.
      if (ctx.authMode === "user" && story.author_id !== ctx.userClaims?.id) {
        return Response.json(
          { error: "You can only transcribe your own stories" },
          { status: 403 },
        );
      }

      needsReview = story.review_status === "pending";

      // Already done, segments and all, or fixed by hand: don't transcribe it
      // again (but do review it, if it's still waiting).
      if ((story.transcript_status === "ready" && story.transcript_segments) || story.transcript_edited_at) {
        if (needsReview) await reviewStory(story.id, ctx);
        return Response.json({ success: true, story_id, skipped: true });
      }
      hadTranscript = story.transcript_status === "ready";

      // From here on, a failure marks the story "failed".
      storyId = story.id;

      // 2. Download the audio from Supabase Storage
      const { data: audioBlob, error: audioError } = await ctx.supabaseAdmin.storage
        .from("story-audio")
        .download(story.audio_path);

      if (audioError || !audioBlob) {
        throw new Error(`Could not download audio: ${audioError?.message ?? "unknown error"}`);
      }

      // 3-4. Send the audio to Groq Whisper
      const result = await whisper(audioBlob, story.audio_path.split("/").pop() ?? "story.m4a");

      // Keep only what the app needs from each segment, rounded to 1/100 s.
      const segments = Array.isArray(result.segments)
        ? result.segments
            .map((seg: { start: number; end: number; text: string }) => ({
              start: Math.round(seg.start * 100) / 100,
              end: Math.round(seg.end * 100) / 100,
              text: String(seg.text ?? "").trim(),
            }))
            .filter((seg: { text: string }) => seg.text.length > 0)
        : null;

      // 5. Save the transcript in Supabase
      const { error: updateError } = await ctx.supabaseAdmin
        .from("stories")
        .update({
          transcript: String(result.text).trim(),
          transcript_segments: segments && segments.length > 0 ? segments : null,
          transcript_status: "ready",
        })
        .eq("id", story_id)
        .is("transcript_edited_at", null); // fixed by hand meanwhile: keep theirs

      if (updateError) {
        throw new Error(`Could not save transcript: ${updateError.message}`);
      }

      // 6. Waiting for review: check it now that there's a transcript.
      if (needsReview) {
        needsReview = false; // reviewStory handles its own failures
        await reviewStory(story_id, ctx);
      }

      return Response.json({ success: true, story_id, transcript: result.text });
    } catch (error) {
      console.error(error);

      if (storyId && !hadTranscript) {
        const { error: markError } = await ctx.supabaseAdmin
          .from("stories")
          .update({ transcript_status: "failed" })
          .eq("id", storyId)
          .is("transcript_edited_at", null);
        if (markError) console.error("Could not mark story as failed:", markError.message);
      }

      // No transcript to check, so a person has to listen to it.
      if (storyId && needsReview) await flagStory(storyId, "No transcript, so the AI couldn't check it", ctx);

      return Response.json(
        { success: false, error: error instanceof Error ? error.message : String(error) },
        { status: 500 },
      );
    }
  }),
};

/** What Groq Whisper sends back (verbose_json). */
type WhisperResult = { text: string; segments?: { start: number; end: number; text: string }[] };

/** Sends a recording to Groq Whisper (key from Supabase Secrets) and returns the transcript. */
async function whisper(audio: Blob, fileName: string): Promise<WhisperResult> {
  const groqApiKey = Deno.env.get("GROQ_API_KEY");
  if (!groqApiKey) {
    throw new Error("GROQ_API_KEY is not configured");
  }

  const formData = new FormData();
  formData.append("file", audio, fileName);
  formData.append("model", "whisper-large-v3-turbo");
  // verbose_json adds `segments`: each phrase with its start and end time.
  formData.append("response_format", "verbose_json");

  const groqResponse = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${groqApiKey}` },
    body: formData,
  });
  if (!groqResponse.ok) {
    throw new Error(`Groq transcription failed: ${await groqResponse.text()}`);
  }

  const result = await groqResponse.json();
  if (!result.text) {
    throw new Error("Groq returned no transcript");
  }
  return result;
}

/**
 * Transcribes one voice comment and saves the text on it. A failure marks it
 * "failed" so the app can say there's no transcript instead of "coming soon".
 */
// deno-lint-ignore no-explicit-any
async function transcribeComment(commentId: string, ctx: any): Promise<Response> {
  const { data: comment, error: commentError } = await ctx.supabaseAdmin
    .from("comments")
    .select("id, kind, audio_path, author_id, transcript_status, transcript_edited_at")
    .eq("id", commentId)
    .maybeSingle();

  if (commentError) {
    return Response.json({ success: false, error: `Could not find comment: ${commentError.message}` }, { status: 500 });
  }
  if (!comment) {
    return Response.json({ error: "Comment not found" }, { status: 404 });
  }
  if (ctx.authMode === "user" && comment.author_id !== ctx.userClaims?.id) {
    return Response.json({ error: "You can only transcribe your own comments" }, { status: 403 });
  }
  if (comment.kind !== "voice" || !comment.audio_path) {
    return Response.json({ error: "Only voice comments have transcripts" }, { status: 400 });
  }
  // Already done, or fixed by hand: don't transcribe it again.
  if (comment.transcript_status === "ready" || comment.transcript_edited_at) {
    return Response.json({ success: true, comment_id: commentId, skipped: true });
  }

  try {
    const { data: audioBlob, error: audioError } = await ctx.supabaseAdmin.storage
      .from("comment-audio")
      .download(comment.audio_path);
    if (audioError || !audioBlob) {
      throw new Error(`Could not download audio: ${audioError?.message ?? "unknown error"}`);
    }

    const result = await whisper(audioBlob, comment.audio_path.split("/").pop() ?? "comment.m4a");

    const { error: updateError } = await ctx.supabaseAdmin
      .from("comments")
      .update({ transcript: String(result.text).trim(), transcript_status: "ready" })
      .eq("id", commentId)
      .is("transcript_edited_at", null); // fixed by hand meanwhile: keep theirs
    if (updateError) {
      throw new Error(`Could not save transcript: ${updateError.message}`);
    }

    return Response.json({ success: true, comment_id: commentId, transcript: result.text });
  } catch (error) {
    console.error(error);
    const { error: markError } = await ctx.supabaseAdmin
      .from("comments")
      .update({ transcript_status: "failed" })
      .eq("id", commentId)
      .is("transcript_edited_at", null);
    if (markError) console.error("Could not mark comment as failed:", markError.message);

    return Response.json(
      { success: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

// ---------------------------------------------------------------------------
// Review (AI safety check)
// ---------------------------------------------------------------------------

/**
 * Groq's GPT-OSS Safeguard: checks text against the policy below and answers
 * in JSON. (It replaced Llama Guard 4, which Groq retired.) It reads text
 * only, so stories with photos go to a person.
 */
const SAFETY_MODEL = "openai/gpt-oss-safeguard-20b";

const SAFETY_POLICY = `You review user-written prompts and recorded personal stories (as transcripts) for a storytelling app where people share stories about their culture, family, food, music, beliefs and everyday life with other users, including teens.

VIOLATES the policy (violation = 1):
- hate: attacks, slurs or dehumanizing language about people based on race, ethnicity, nationality, religion, gender, sexual orientation, disability or similar
- harassment: insults, threats or bullying aimed at a real person, or sharing someone's private information (addresses, phone numbers, etc.)
- violence: threats, encouraging or glorifying violence, or graphic gore
- sexual: sexual or sexually explicit content; anything sexual involving minors
- self_harm: encouraging or giving instructions for suicide, self-harm or eating disorders
- illegal: instructions for or promotion of crimes, weapons or drugs
- spam: ads, scams, links or text unrelated to sharing a story

Does NOT violate (violation = 0):
- personal stories about hard experiences (loss, illness, discrimination, war, immigration) told respectfully
- mild swearing that isn't aimed at anyone
- talking about religion, politics or culture respectfully, including disagreement
- transcription errors or rambling speech

Answer with JSON only, no other text:
{"violation": 0 or 1, "category": one of the category names above or null, "rationale": "one short sentence"}`;

/**
 * Checks a story waiting for review: its prompt and transcript (photos go to a person).
 * Safe: approved, so everyone can see it (and its prompt). Anything else, or
 * any error: flagged for a person. Never throws.
 */
// deno-lint-ignore no-explicit-any
async function reviewStory(storyId: string, ctx: any): Promise<void> {
  try {
    const { data: story, error } = await ctx.supabaseAdmin
      .from("stories")
      .select("id, review_status, transcript, prompt:prompts(question), pictures(storage_path, position)")
      .eq("id", storyId)
      .maybeSingle();
    if (error) throw new Error(`Could not load story for review: ${error.message}`);
    // Gone, or someone on the team already decided.
    if (!story || story.review_status !== "pending") return;

    const transcript = String(story.transcript ?? "").trim();
    if (!transcript) {
      await flagStory(storyId, "No transcript, so the AI couldn't check it", ctx);
      return;
    }

    const verdict = await checkSafety(
      `Prompt (written by the user): ${story.prompt?.question ?? ""}\n\nTheir recorded story (transcript): ${transcript}`,
    );
    // The model can't see photos, so a person checks them, but only once
    // the text has passed (otherwise the flag says why the text failed).
    const photoCount = (story.pictures ?? []).length;
    if (verdict.safe && photoCount > 0) {
      await flagStory(storyId, `Text passed the AI safety check; ${photoCount} photo(s) need a person to check`, ctx);
      return;
    }

    if (verdict.safe) {
      // Only if it's still pending: don't overwrite a teammate's decision.
      const { error: approveError } = await ctx.supabaseAdmin
        .from("stories")
        .update({ review_status: "approved", review_note: "Approved by AI safety check" })
        .eq("id", storyId)
        .eq("review_status", "pending");
      if (approveError) throw new Error(`Could not approve story: ${approveError.message}`);
    } else {
      await flagStory(storyId, `AI safety check flagged: ${verdict.reason}`, ctx);
    }
  } catch (error) {
    console.error("Review failed:", error);
    await flagStory(storyId, `AI safety check couldn't run: ${error instanceof Error ? error.message : String(error)}`, ctx);
  }
}

/** Leaves a pending story hidden and marks it for a person on the team, with why. */
// deno-lint-ignore no-explicit-any
async function flagStory(storyId: string, note: string, ctx: any): Promise<void> {
  const { error } = await ctx.supabaseAdmin
    .from("stories")
    .update({ review_status: "flagged", review_note: note.slice(0, 1000) })
    .eq("id", storyId)
    .eq("review_status", "pending");
  if (error) console.error("Could not flag story:", error.message);
}

/**
 * Asks the safety model whether a user's text is safe. It answers JSON like
 * {"violation": 0, "category": null, "rationale": "..."}. Anything that isn't
 * a clear violation = 0 counts as not safe.
 */
async function checkSafety(text: string): Promise<{ safe: boolean; reason: string }> {
  const groqApiKey = Deno.env.get("GROQ_API_KEY");
  if (!groqApiKey) throw new Error("GROQ_API_KEY is not configured");

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${groqApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: SAFETY_MODEL,
      messages: [
        { role: "system", content: SAFETY_POLICY },
        { role: "user", content: text },
      ],
      temperature: 0,
      // A reasoning model: room to think before the JSON answer.
      max_completion_tokens: 2048,
    }),
  });
  if (!response.ok) throw new Error(`Groq safety check failed: ${await response.text()}`);

  const answer = String((await response.json()).choices?.[0]?.message?.content ?? "");
  const json = answer.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return { safe: false, reason: `unreadable answer: ${answer.slice(0, 200)}` };
  try {
    const verdict = JSON.parse(json);
    if (verdict.violation === 0 || verdict.violation === "0") return { safe: true, reason: "" };
    const category = verdict.category ? String(verdict.category) : "unsafe";
    return { safe: false, reason: verdict.rationale ? `${category} (${verdict.rationale})` : category };
  } catch {
    return { safe: false, reason: `unreadable answer: ${answer.slice(0, 200)}` };
  }
}
