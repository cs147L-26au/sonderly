-- Chunk 2: Starter prompts (3 per theme)
--
-- DRAFTS for the team to review. Edit or replace them here before running,
-- or later in the Supabase dashboard (Table Editor -> prompts).
-- To retire a prompt, set is_active = false instead of deleting it, so old
-- stories that answered it keep their question.

insert into public.prompts (theme, question) values
  ('food',     'What dish reminds you of home, and who taught you to make it?'),
  ('food',     'Describe a meal your family makes for a special occasion.'),
  ('food',     'What food from your culture do you wish more people knew about?'),

  ('music',    'What song did your family play at celebrations?'),
  ('music',    'Tell us about a song that someone older sang or played for you.'),
  ('music',    'What music makes you feel connected to where you come from?'),

  ('beliefs',  'What saying or piece of advice was passed down in your family?'),
  ('beliefs',  'Describe a tradition or ritual that is meaningful to you.'),
  ('beliefs',  'What is a value your family holds that shapes who you are?'),

  ('dance',    'Is there a dance from your culture you remember seeing or learning?'),
  ('dance',    'Tell us about a celebration where everyone danced.'),
  ('dance',    'Who taught you to dance, and what do you remember about it?'),

  ('fashion',  'Describe a piece of clothing that has meaning in your family or culture.'),
  ('fashion',  'What did people wear for a special event you remember?'),
  ('fashion',  'Is there an item of clothing or jewelry that was passed down to you?'),

  ('heritage', 'Tell us a story about where your family comes from.'),
  ('heritage', 'What is something about your heritage you are proud of?'),
  ('heritage', 'Describe a place that feels connected to your family''s history.');
