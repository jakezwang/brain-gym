CREATE INDEX IF NOT EXISTS attempts_measured_lesson_days
ON attempts (uid, json_extract(payload, '$.measuredLessonDay'))
WHERE json_extract(payload, '$.measuredLessonDay') IS NOT NULL;
