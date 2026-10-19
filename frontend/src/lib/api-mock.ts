import { Job, MatchBreakdown, Application, InterviewSession, InterviewAnswerFeedback, ApplicationStatus } from "@/types";
import { MOCK_JOBS, MOCK_MATCH_ANALYSIS, MOCK_APPLICATIONS, MOCK_INTERVIEW_QUESTIONS } from "@/mock/data";

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

let jobsStore = [...MOCK_JOBS];
let applicationsStore = [...MOCK_APPLICATIONS];
const sessionsStore: Record<string, InterviewSession> = {};

export async function getJobs(params?: {
  query?: string;
  location?: string;
  workplaceType?: string;
  minScore?: number;
}): Promise<(Job & { matchScore: number })[]> {
  await delay();
  let result = jobsStore.map((job) => ({
    ...job,
    matchScore: MOCK_MATCH_ANALYSIS[job.id]?.overallScore ?? 75,
  }));

  if (params?.query) {
    const q = params.query.toLowerCase();
    result = result.filter(
      (j) =>
        j.title.toLowerCase().includes(q) ||
        j.company.toLowerCase().includes(q) ||
        j.skillsRequired.some((s) => s.toLowerCase().includes(q))
    );
  }

  if (params?.location && params.location !== "Tất cả địa điểm") {
    result = result.filter((j) => j.location.toLowerCase().includes(params.location!.toLowerCase()));
  }

  if (params?.workplaceType && params.workplaceType !== "Tất cả") {
    result = result.filter((j) => j.workplaceType === params.workplaceType);
  }

  if (params?.minScore) {
    result = result.filter((j) => j.matchScore >= params.minScore!);
  }

  return result.sort((a, b) => b.matchScore - a.matchScore);
}

export async function getJobById(id: string): Promise<Job | null> {
  await delay(200);
  return jobsStore.find((j) => j.id === id) || null;
}

export async function getMatchAnalysis(jobId: string, _cvId?: string): Promise<MatchBreakdown> {
  await delay(400);
  return (
    MOCK_MATCH_ANALYSIS[jobId] || {
      overallScore: 80,
      categoryScores: {
        skills: 82,
        experience: 78,
        education: 85,
        certifications: 80,
        language: 85,
      },
      matchedSkills: ["React", "TypeScript", "Tailwind CSS"],
      missingSkills: ["Docker", "Kubernetes"],
      relevantExperienceSummary: "Hồ sơ ứng viên có các kỹ năng lập trình web cơ bản tương thích với vị trí.",
      explanation: "Mức độ phù hợp đạt 80%. Ứng viên có kỹ năng nền tảng vững, cần bổ sung thêm kiến thức hạ tầng triển khai.",
      skillGapAnalysis: [
        {
          missingSkill: "Docker",
          importance: "Medium",
          recommendation: "Cần tìm hiểu thêm về containerization cho ứng dụng web."
        }
      ],
      interviewPreparationTips: ["Ôn tập các câu hỏi kỹ thuật về Frontend và tối ưu giao diện."]
    }
  );
}

export async function getApplications(role: "candidate" | "recruiter"): Promise<Application[]> {
  await delay(300);
  if (role === "candidate") {
    return applicationsStore.filter((a) => a.candidateId === "cand-1");
  }
  return applicationsStore;
}

export async function submitApplication(data: {
  jobId: string;
  candidateId: string;
  candidateName: string;
  candidateAvatar: string;
  candidateEmail: string;
  cvId: string;
  cvTitle: string;
  notes?: string;
}): Promise<Application> {
  await delay(500);
  const job = jobsStore.find((j) => j.id === data.jobId);
  const matchScore = MOCK_MATCH_ANALYSIS[data.jobId]?.overallScore ?? 85;

  const newApp: Application = {
    id: `app-${Date.now()}`,
    jobId: data.jobId,
    jobTitle: job?.title || "Vị trí tuyển dụng",
    company: job?.company || "Công ty",
    companyLogo: job?.companyLogo || "https://images.unsplash.com/photo-1549923746-c502d488b3ea?w=100",
    candidateId: data.candidateId,
    candidateName: data.candidateName,
    candidateAvatar: data.candidateAvatar,
    candidateEmail: data.candidateEmail,
    cvId: data.cvId,
    cvTitle: data.cvTitle,
    appliedAt: new Date().toISOString(),
    status: "Applied",
    matchScore,
    notes: data.notes,
  };

  applicationsStore.unshift(newApp);
  return newApp;
}

export async function updateApplicationStatus(
  appId: string,
  newStatus: ApplicationStatus
): Promise<Application | null> {
  await delay(300);
  const app = applicationsStore.find((a) => a.id === appId);
  if (app) {
    app.status = newStatus;
    return { ...app };
  }
  return null;
}

export async function createJobPosting(newJobData: Omit<Job, "id" | "postedDate" | "applicantsCount">): Promise<Job> {
  await delay(500);
  const newJob: Job = {
    ...newJobData,
    id: `job-${Date.now()}`,
    postedDate: new Date().toISOString().split("T")[0],
    applicantsCount: 0,
  };
  jobsStore.unshift(newJob);
  return newJob;
}

// Adaptive Mock Interview Services
export async function startInterviewSession(jobId: string, cvId: string): Promise<InterviewSession> {
  await delay(400);
  const job = jobsStore.find((j) => j.id === jobId);
  const questions = MOCK_INTERVIEW_QUESTIONS[jobId as keyof typeof MOCK_INTERVIEW_QUESTIONS] || MOCK_INTERVIEW_QUESTIONS["job-1"];

  const session: InterviewSession = {
    id: `session-${Date.now()}`,
    candidateId: "cand-1",
    jobId,
    jobTitle: job?.title || "Senior Frontend Engineer",
    company: job?.company || "TechNova Solutions",
    cvId,
    status: "in-progress",
    startedAt: new Date().toISOString(),
    currentQuestionIndex: 0,
    questions,
    answers: {},
  };

  sessionsStore[session.id] = session;
  return session;
}

export async function getInterviewSession(sessionId: string): Promise<InterviewSession | null> {
  await delay(200);
  return sessionsStore[sessionId] || null;
}

export async function submitInterviewAnswer(
  sessionId: string,
  questionId: string,
  answerText: string
): Promise<{ session: InterviewSession; feedback: InterviewAnswerFeedback }> {
  await delay(800); // Simulate Gemini LLM evaluation delay
  let session = sessionsStore[sessionId];
  if (!session) {
    session = {
      id: sessionId,
      candidateId: "cand-1",
      jobId: "job-1",
      jobTitle: "Senior Frontend Engineer",
      company: "TechNova Solutions",
      cvId: "cv-1",
      status: "in-progress",
      startedAt: new Date().toISOString(),
      currentQuestionIndex: 0,
      questions: MOCK_INTERVIEW_QUESTIONS["job-1"],
      answers: {},
    };
    sessionsStore[sessionId] = session;
  }

  const wordCount = answerText.trim().split(/\s+/).length;
  let score = 75;
  if (wordCount > 50) score += 15;
  if (wordCount < 15) score -= 25;
  score = Math.min(Math.max(score, 45), 96);

  const feedback: InterviewAnswerFeedback = {
    score,
    strengths: [
      "Câu trả lời đi đúng trọng tâm câu hỏi và thể hiện kiến thức thực tế.",
      "Có đề cập đến phương pháp đo lường và tối ưu cụ thể.",
      "Thái độ tự tin và cấu trúc ý rõ ràng."
    ],
    weaknesses: [
      wordCount < 40 ? "Câu trả lời còn hơi ngắn, có thể diễn giải thêm ví dụ tình huống cụ thể." : "Có thể nêu thêm chỉ số định lượng (metrics) trước và sau khi tối ưu.",
      "Cần liên hệ chặt chẽ hơn với quy mô người dùng lớn trong môi trường production."
    ],
    missingKeyPoints: [
      "Giải thích sâu hơn về cơ chế cache trên CDN / Edge Network.",
      "Đánh giá rủi ro và phương án rollback khi gặp lỗi."
    ],
    suggestedImprovement: "Để đạt điểm tối đa từ nhà tuyển dụng, bạn nên dùng mô hình STAR: Nêu rõ Bối cảnh (Situation), Nhiệm vụ (Task), Hành động cụ thể (Action) và Kết quả đo lường được (Result).",
    sampleAnswer: "Ví dụ câu trả lời xuất sắc: 'Tại dự án trước, khi nhận thấy FCP lên tới 2.4s do bundle size quá nặng (~3.2MB), tôi đã tách các component phức tạp sang Server Components và áp dụng dynamic import. Kết quả sau 2 tuần, dung lượng ban đầu giảm 55% và FCP đạt 1.1s theo báo cáo Lighthouse.'"
  };

  session.answers[questionId] = {
    candidateAnswer: answerText,
    submittedAt: new Date().toISOString(),
    feedback,
  };

  session.currentQuestionIndex += 1;

  if (session.currentQuestionIndex >= session.questions.length) {
    session.status = "completed";
    session.completedAt = new Date().toISOString();

    const answerList = Object.values(session.answers);
    const avgScore = Math.round(
      answerList.reduce((acc, curr) => acc + curr.feedback.score, 0) / (answerList.length || 1)
    );

    session.finalReport = {
      overallScore: avgScore,
      competencyScores: {
        technical: Math.min(avgScore + 3, 98),
        problemSolving: Math.max(avgScore - 2, 70),
        communication: Math.min(avgScore + 1, 95),
        confidence: Math.max(avgScore - 4, 68),
        fitForRole: avgScore,
      },
      overallSummary: `Ứng viên thể hiện năng lực chuyên môn rất tốt cho vị trí ${session.jobTitle}. Khả năng nắm bắt công nghệ lõi và tư duy xử lý vấn đề mượt mà. Đã trả lời thuyết phục các câu hỏi đào sâu vào Skill Gap.`,
      keyStrengths: [
        "Nắm chắc kiến thức cốt lõi về React, Next.js và tối ưu hiệu năng web.",
        "Tư duy giải thích vấn đề kỹ thuật có logic, mạch lạc.",
        "Chủ động đưa ra giải pháp thay thế khi gặp công nghệ chưa có nhiều kinh nghiệm."
      ],
      priorityImprovements: [
        "Luyện tập thêm việc sử dụng số liệu định lượng (metrics, % tăng trưởng) khi trả lời phỏng vấn.",
        "Củng cố kiến thức triển khai Docker và cấu hình CI/CD để hoàn thiện năng lực Full-cycle."
      ],
      readinessVerdict: avgScore >= 85 ? "Rất sẵn sàng" : "Khá tiềm năng - Cần luyện thêm"
    };
  }

  sessionsStore[sessionId] = session;
  return { session, feedback };
}
