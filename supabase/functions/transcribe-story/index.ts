import { withSupabase } from "npm:@supabase/server@1";

export default {
  fetch: withSupabase({ auth: "user"  }, async (req, ctx) => {
    try {
      const { story_id } = await req.json();

      if (!story_id) {
        return Response.json(
          { error: "Missing story_id" },
          { status: 400 }
        );
      }

      // 1. Find the story in the database
      const { data: story, error: storyError } =
        await ctx.supabaseAdmin
          .from("stories")
          .select("id, audio_path, author_id")
          .eq("id", story_id)
          .single();

      if (storyError || !story) {
        throw new Error(
          `Could not find story: ${storyError?.message ?? "unknown error"}`
        );
      }
      if (story.author_id !== ctx.userClaims.sub) {
        return Response.json(
          { error: "You can only transcribe your own stories" },
          { status: 403 }
  );
}

      // 2. Download the audio from Supabase Storage
      const { data: audioBlob, error: audioError } =
        await ctx.supabaseAdmin.storage
          .from("story-audio")
          .download(story.audio_path);

      if (audioError || !audioBlob) {
        throw new Error(
          `Could not download audio: ${audioError?.message ?? "unknown error"}`
        );
      }

      // 3. Get the Groq API key from Supabase Secrets
      const groqApiKey = Deno.env.get("GROQ_API_KEY");

      if (!groqApiKey) {
        throw new Error("GROQ_API_KEY is not configured");
      }

      // 4. Send the audio to Groq Whisper
      const formData = new FormData();

      const fileName =
        story.audio_path.split("/").pop() ?? "story.m4a";

      formData.append("file", audioBlob, fileName);
      formData.append("model", "whisper-large-v3-turbo");
      formData.append("response_format", "json");

      const groqResponse = await fetch(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${groqApiKey}`,
          },
          body: formData,
        }
      );

      if (!groqResponse.ok) {
        const errorText = await groqResponse.text();

        throw new Error(
          `Groq transcription failed: ${errorText}`
        );
      }

      const result = await groqResponse.json();

      if (!result.text) {
        throw new Error("Groq returned no transcript");
      }

      // 5. Save the transcript in Supabase
      const { error: updateError } =
        await ctx.supabaseAdmin
          .from("stories")
          .update({
            transcript: result.text,
            transcript_status: "ready",
          })
          .eq("id", story_id);

      if (updateError) {
        throw new Error(
          `Could not save transcript: ${updateError.message}`
        );
      }

      return Response.json({
        success: true,
        story_id,
        transcript: result.text,
      });
    } catch (error) {
      console.error(error);

      return Response.json(
        {
          success: false,
          error:
            error instanceof Error
              ? error.message
              : String(error),
        },
        { status: 500 }
      );
    }
  }),
};
