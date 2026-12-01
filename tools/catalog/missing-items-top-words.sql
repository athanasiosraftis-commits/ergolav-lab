-- Για εκτέλεση από τον Φίλιππο στον SQL Editor της Supabase.
-- Κάθε λέξη μετρά μία φορά ανά καταγεγραμμένο όνομα, με βάρος count.
SELECT words.word, SUM(m.count::bigint) AS mentions
FROM public.missing_items AS m
CROSS JOIN LATERAL (
    SELECT DISTINCT token AS word
    FROM regexp_split_to_table(m.name, '[[:space:]]+') AS tokens(token)
    WHERE char_length(token) >= 2
) AS words
GROUP BY words.word
ORDER BY mentions DESC, words.word
LIMIT 50;
