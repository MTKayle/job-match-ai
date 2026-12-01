-- V10: Add experience range to jobs table
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS experience_min INTEGER;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS experience_max INTEGER;

-- Backfill existing jobs based on job_level
UPDATE jobs SET experience_min = 0, experience_max = 0 WHERE (job_level = 'INTERN' OR job_level = 'FRESHER') AND experience_min IS NULL;
UPDATE jobs SET experience_min = 1, experience_max = 2 WHERE job_level = 'JUNIOR' AND experience_min IS NULL;
UPDATE jobs SET experience_min = 2, experience_max = 4 WHERE job_level = 'MID_LEVEL' AND experience_min IS NULL;
UPDATE jobs SET experience_min = 4, experience_max = 6 WHERE job_level = 'SENIOR' AND experience_min IS NULL;
UPDATE jobs SET experience_min = 6, experience_max = 8 WHERE (job_level = 'LEAD' OR job_level = 'MANAGER') AND experience_min IS NULL;
UPDATE jobs SET experience_min = 2, experience_max = 4 WHERE experience_min IS NULL;
