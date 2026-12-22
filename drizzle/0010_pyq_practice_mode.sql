-- Objective previous-year papers: let the student choose exam mode or practice mode.
UPDATE "tests" SET "answer_reveal" = 'user_choice'
WHERE "kind" = 'pyq_full'
  AND "pyq_paper_id" IN (SELECT "id" FROM "pyq_papers" WHERE "paper_type" = 'objective');
