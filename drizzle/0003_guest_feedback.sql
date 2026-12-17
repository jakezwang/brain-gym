CREATE TABLE IF NOT EXISTS guest_feedback (
  receipt TEXT PRIMARY KEY,
  response TEXT NOT NULL CHECK (response IN ('again', 'unsure', 'no'))
);
