-- Default current-affairs sources. Runs once; admins manage sources from /admin/current-affairs/sources.
INSERT INTO public.ca_sources (name, type, url, is_active, attribution_text, is_government)
SELECT 'PIB', 'rss', 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', true,
       'Summarised from Press Information Bureau (PIB) releases, Government of India.', true
WHERE NOT EXISTS (SELECT 1 FROM public.ca_sources WHERE url = 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3');--> statement-breakpoint

INSERT INTO public.ca_sources (name, type, url, is_active, attribution_text, is_government)
SELECT 'StudyPods', 'manual', NULL, true, 'Written by the StudyPods team.', false
WHERE NOT EXISTS (SELECT 1 FROM public.ca_sources WHERE type = 'manual');
