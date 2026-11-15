-- Migration V10: Add Interview Sessions and Exchanges tables
CREATE TABLE IF NOT EXISTS interview_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    cv_id UUID REFERENCES cvs(id) ON DELETE SET NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS',
    current_question_number INT NOT NULL DEFAULT 1,
    max_questions INT NOT NULL DEFAULT 4,
    overall_score NUMERIC(5, 2),
    overall_assessment TEXT,
    strengths TEXT,
    weaknesses TEXT,
    recommendation VARCHAR(50),
    recruiter_note TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS interview_exchanges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    sequence_number INT NOT NULL,
    stage VARCHAR(50) NOT NULL,
    question_text TEXT NOT NULL,
    question_type VARCHAR(30) DEFAULT 'TECHNICAL',
    related_skill VARCHAR(100),
    answer_text TEXT,
    score NUMERIC(5, 2),
    feedback TEXT,
    strength_noted TEXT,
    improvement_area TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS ix_interview_sessions_candidate ON interview_sessions(candidate_id);
CREATE INDEX IF NOT EXISTS ix_interview_sessions_job ON interview_sessions(job_id);
CREATE INDEX IF NOT EXISTS ix_interview_exchanges_session ON interview_exchanges(session_id);

