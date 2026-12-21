ALTER TABLE guest_feedback ADD COLUMN review_context TEXT
  CHECK (review_context IN ('pair_l1', 'pair_l1_engineer'));
