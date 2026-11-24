// Transcribes one story: downloads its recording, sends it to Groq Whisper,
// and saves the text on the story, plus its timed segments (when each phrase
// starts and ends) so the app can highlight the line being said.
//
// Who can call it:
// - the database (the trigger in supabase/migrations), using the project's
//   secret key in the `apikey` header. This is how every new story gets
//   transcribed.
// - a signed-in user, for their own story only.
//
// Deploy with the platform's JWT check off (see supabase/config.toml), so the
// secret-key call gets through. withSupabase still checks every caller.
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
      const { story_id } = await req.json();

      if (!story_id) {
        return Response.json({ error: "Missing story_id" }, { status: 400 });
      }

      // 1. Find the story in the database
      const { data: story, error: storyError } = await ctx.supabaseAdmin
        .from("stories")
        .select("id, audio_path, author_id, transcript_status, transcript_segments")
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

      // Already done, segments and all: don't pay to transcribe it again.
      if (story.transcript_status === "ready" && story.transcript_segments) {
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

      // 3. Get the Groq API key from Supabase Secrets
      const groqApiKey = Deno.env.get("GROQ_API_KEY");

      if (!groqApiKey) {
        throw new Error("GROQ_API_KEY is not configured");
      }

      // 4. Send the audio to Groq Whisper
      const formData = new FormData();
      const fileName = story.audio_path.split("/").pop() ?? "story.m4a";

      formData.append("file", audioBlob, fileName);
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
        .eq("id", story_id);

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
          .eq("id", storyId);
        if (markError) console.error("Could not mark story as failed:", markError.message);
      }

      return Response.json(
        { success: false, error: error instanceof Error ? error.message : String(error) },
        { status: 500 },
      );
    }
  }),
};
