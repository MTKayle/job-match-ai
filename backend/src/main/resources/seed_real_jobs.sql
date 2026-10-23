-- Seed script for real companies, jobs, requirements and candidate skills

-- 1. Insert Companies
INSERT INTO companies (id, name, website, description)
VALUES 
  ('c1111111-1111-1111-1111-111111111111', 'TechNova Solutions', 'https://technova.io', 'Nền tảng công nghệ tài chính thế hệ mới'),
  ('c2222222-2222-2222-2222-222222222222', 'FPT Software & AI Hub', 'https://fptsoftware.com', 'Tập đoàn công nghệ hàng đầu Việt Nam'),
  ('c3333333-3333-3333-3333-333333333333', 'VNG Corporation', 'https://vng.com.vn', 'Doanh nghiệp Kỳ lân công nghệ đầu tiên tại Việt Nam')
ON CONFLICT (name) DO UPDATE SET updated_at = NOW();

-- 2. Recruiter Profile for thanhvanguyen902@gmail.com
INSERT INTO recruiter_profiles (id, user_id, company_id, title)
VALUES (
  'fa111111-1111-1111-1111-111111111111',
  'd9ea4fd1-d95c-4371-876d-8a53deabda44',
  'c1111111-1111-1111-1111-111111111111',
  'Talent Acquisition Lead'
) ON CONFLICT (user_id) DO NOTHING;

-- 3. Candidate Skills for Candidate Profile 56f00191-5ea7-4416-b46e-0d5d4a2d9c18
INSERT INTO candidate_skills (id, candidate_id, name, proficiency, years_experience)
VALUES
  (gen_random_uuid(), '56f00191-5ea7-4416-b46e-0d5d4a2d9c18', 'React', 'ADVANCED', 4),
  (gen_random_uuid(), '56f00191-5ea7-4416-b46e-0d5d4a2d9c18', 'Next.js', 'ADVANCED', 3),
  (gen_random_uuid(), '56f00191-5ea7-4416-b46e-0d5d4a2d9c18', 'TypeScript', 'ADVANCED', 3),
  (gen_random_uuid(), '56f00191-5ea7-4416-b46e-0d5d4a2d9c18', 'Tailwind CSS', 'ADVANCED', 3),
  (gen_random_uuid(), '56f00191-5ea7-4416-b46e-0d5d4a2d9c18', 'RESTful API', 'ADVANCED', 4),
  (gen_random_uuid(), '56f00191-5ea7-4416-b46e-0d5d4a2d9c18', 'Git', 'ADVANCED', 4),
  (gen_random_uuid(), '56f00191-5ea7-4416-b46e-0d5d4a2d9c18', 'Node.js', 'INTERMEDIATE', 2),
  (gen_random_uuid(), '56f00191-5ea7-4416-b46e-0d5d4a2d9c18', 'Python', 'INTERMEDIATE', 2),
  (gen_random_uuid(), '56f00191-5ea7-4416-b46e-0d5d4a2d9c18', 'FastAPI', 'INTERMEDIATE', 1)
ON CONFLICT (candidate_id, name) DO NOTHING;

-- 4. Insert Real Published Jobs
INSERT INTO jobs (id, company_id, created_by, title, description, location, job_status, job_type, job_level, salary_min, salary_max, salary_currency, is_active, ai_processing_status)
VALUES
  (
    '11111111-1111-1111-1111-111111111111',
    'c1111111-1111-1111-1111-111111111111',
    'd9ea4fd1-d95c-4371-876d-8a53deabda44',
    'Senior / Middle Frontend Engineer (React, Next.js)',
    'Chúng tôi đang tìm kiếm kỹ sư Frontend đam mê công nghệ để cùng xây dựng nền tảng SaaS phục vụ hơn 500,000 người dùng doanh nghiệp. Bạn sẽ làm việc chặt chẽ với team Product và AI để mang lại trải nghiệm mượt mà, tối ưu hiệu năng.',
    'TP. Hồ Chí Minh',
    'PUBLISHED',
    'FULL_TIME',
    'MID_LEVEL',
    25000000,
    42000000,
    'VND',
    true,
    'COMPLETED'
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    'c2222222-2222-2222-2222-222222222222',
    'd9ea4fd1-d95c-4371-876d-8a53deabda44',
    'AI Web Application Engineer (GenAI & LLM Integration)',
    'Cơ hội tham gia trung tâm phát triển giải pháp AI thế hệ mới tại FPT Software. Bạn sẽ là cầu nối quan trọng giữa các mô hình AI/LLM tiên tiến (Gemini, Claude, GPT) và sản phẩm người dùng cuối.',
    'TP. Hồ Chí Minh',
    'PUBLISHED',
    'FULL_TIME',
    'JUNIOR',
    20000000,
    35000000,
    'VND',
    true,
    'COMPLETED'
  ),
  (
    '33333333-3333-3333-3333-333333333333',
    'c3333333-3333-3333-3333-333333333333',
    'd9ea4fd1-d95c-4371-876d-8a53deabda44',
    'Fullstack Web Developer (Node.js & React)',
    'Gia nhập đội ngũ phát triển nền tảng dịch vụ số tại VNG Campus. Chúng tôi tìm kiếm Fullstack Developer chịu trách nhiệm từ thiết kế database đến xây dựng giao diện tương tác cao.',
    'TP. Hồ Chí Minh',
    'PUBLISHED',
    'FULL_TIME',
    'MID_LEVEL',
    28000000,
    45000000,
    'VND',
    true,
    'COMPLETED'
  ),
  (
    '44444444-4444-4444-4444-444444444444',
    'c1111111-1111-1111-1111-111111111111',
    'd9ea4fd1-d95c-4371-876d-8a53deabda44',
    'AI Research & Machine Learning Engineer',
    'Nghiên cứu và triển khai các thuật toán học máy, Fine-tuning mô hình ngôn ngữ lớn (LLMs) phục vụ các hệ thống gợi ý và xếp hạng ứng viên theo thời gian thực.',
    'TP. Hồ Chí Minh',
    'PUBLISHED',
    'FULL_TIME',
    'SENIOR',
    35000000,
    60000000,
    'VND',
    true,
    'COMPLETED'
  ),
  (
    '55555555-5555-5555-5555-555555555555',
    'c3333333-3333-3333-3333-333333333333',
    'd9ea4fd1-d95c-4371-876d-8a53deabda44',
    'DevOps & Cloud Infrastructure Engineer',
    'Vận hành và quản lý hạ tầng Cloud Kubernetes, CI/CD pipeline, tối ưu hóa chi phí và đảm bảo hệ thống có độ sẵn sàng cao (High Availability).',
    'TP. Hồ Chí Minh',
    'PUBLISHED',
    'FULL_TIME',
    'MID_LEVEL',
    30000000,
    50000000,
    'VND',
    true,
    'COMPLETED'
  )
ON CONFLICT (id) DO UPDATE SET 
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  location = EXCLUDED.location,
  job_type = EXCLUDED.job_type,
  job_level = EXCLUDED.job_level,
  salary_min = EXCLUDED.salary_min,
  salary_max = EXCLUDED.salary_max,
  updated_at = NOW();

-- 5. Insert Job Requirements
-- Job 1: Frontend Engineer
INSERT INTO job_requirements (id, job_id, category, name, minimum_years, is_required)
VALUES
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'TECHNICAL', 'React', 2, true),
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'TECHNICAL', 'Next.js', 2, true),
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'TECHNICAL', 'TypeScript', 2, true),
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'TECHNICAL', 'Tailwind CSS', 1, true),
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'TECHNICAL', 'RESTful API', 2, true),
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'TECHNICAL', 'Git', 2, true),
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'TECHNICAL', 'Docker', 1, false)
ON CONFLICT (job_id, category, name) DO NOTHING;

-- Job 2: AI Web Application Engineer
INSERT INTO job_requirements (id, job_id, category, name, minimum_years, is_required)
VALUES
  (gen_random_uuid(), '22222222-2222-2222-2222-222222222222', 'TECHNICAL', 'React', 1, true),
  (gen_random_uuid(), '22222222-2222-2222-2222-222222222222', 'TECHNICAL', 'Next.js', 1, true),
  (gen_random_uuid(), '22222222-2222-2222-2222-222222222222', 'TECHNICAL', 'TypeScript', 1, true),
  (gen_random_uuid(), '22222222-2222-2222-2222-222222222222', 'TECHNICAL', 'Large Language Models', 1, true),
  (gen_random_uuid(), '22222222-2222-2222-2222-222222222222', 'TECHNICAL', 'Python', 1, false),
  (gen_random_uuid(), '22222222-2222-2222-2222-222222222222', 'TECHNICAL', 'FastAPI', 1, false)
ON CONFLICT (job_id, category, name) DO NOTHING;

-- Job 3: Fullstack Developer
INSERT INTO job_requirements (id, job_id, category, name, minimum_years, is_required)
VALUES
  (gen_random_uuid(), '33333333-3333-3333-3333-333333333333', 'TECHNICAL', 'React', 2, true),
  (gen_random_uuid(), '33333333-3333-3333-3333-333333333333', 'TECHNICAL', 'Node.js', 2, true),
  (gen_random_uuid(), '33333333-3333-3333-3333-333333333333', 'TECHNICAL', 'TypeScript', 2, true),
  (gen_random_uuid(), '33333333-3333-3333-3333-333333333333', 'TECHNICAL', 'PostgreSQL', 2, true),
  (gen_random_uuid(), '33333333-3333-3333-3333-333333333333', 'TECHNICAL', 'Docker', 1, false)
ON CONFLICT (job_id, category, name) DO NOTHING;

-- Job 4: AI Research Engineer
INSERT INTO job_requirements (id, job_id, category, name, minimum_years, is_required)
VALUES
  (gen_random_uuid(), '44444444-4444-4444-4444-444444444444', 'TECHNICAL', 'Python', 3, true),
  (gen_random_uuid(), '44444444-4444-4444-4444-444444444444', 'TECHNICAL', 'PyTorch', 2, true),
  (gen_random_uuid(), '44444444-4444-4444-4444-444444444444', 'TECHNICAL', 'Large Language Models', 2, true),
  (gen_random_uuid(), '44444444-4444-4444-4444-444444444444', 'TECHNICAL', 'PostgreSQL', 1, false)
ON CONFLICT (job_id, category, name) DO NOTHING;

-- Job 5: DevOps Engineer
INSERT INTO job_requirements (id, job_id, category, name, minimum_years, is_required)
VALUES
  (gen_random_uuid(), '55555555-5555-5555-5555-555555555555', 'TECHNICAL', 'Docker', 2, true),
  (gen_random_uuid(), '55555555-5555-5555-5555-555555555555', 'TECHNICAL', 'Kubernetes', 2, true),
  (gen_random_uuid(), '55555555-5555-5555-5555-555555555555', 'TECHNICAL', 'CI/CD', 2, true),
  (gen_random_uuid(), '55555555-5555-5555-5555-555555555555', 'TECHNICAL', 'AWS', 1, false)
ON CONFLICT (job_id, category, name) DO NOTHING;

-- 6. Demo CV for Candidate 56f00191-5ea7-4416-b46e-0d5d4a2d9c18 (Le Quang Thanh)
INSERT INTO cvs (id, candidate_id, object_key, original_filename, content_type, metadata, status, ai_processing_status)
VALUES (
  'c0000000-0000-0000-0000-000000000001',
  '56f00191-5ea7-4416-b46e-0d5d4a2d9c18',
  'cvs/56f00191-5ea7-4416-b46e-0d5d4a2d9c18/CV_Le_Quang_Thanh.pdf',
  'CV_Le_Quang_Thanh_Frontend_Developer.pdf',
  'application/pdf',
  '{"skills": ["React", "Next.js", "TypeScript", "Tailwind CSS", "Node.js", "RESTful API"], "experience_years": 3}'::jsonb,
  'ACTIVE',
  'COMPLETED'
) ON CONFLICT (id) DO NOTHING;

