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
        .select("id, audio_path, author_id, transcript_status, transcript_segments, transcript_edited_at")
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

      // Already done, segments and all, or fixed by hand: don't transcribe it again.
      if ((story.transcript_status === "ready" && story.transcript_segments) || story.transcript_edited_at) {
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
