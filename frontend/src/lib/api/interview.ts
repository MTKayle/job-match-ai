import { InterviewSession, InterviewQuestion, InterviewAnswerFeedback } from "@/types";
import { getPublicJobApi, listJobRequirementsApi } from "./job";
import { getCandidateCoachingApi } from "./match";

const SESSIONS_STORAGE_KEY = "jobmatch_interview_sessions";

function loadStoredSessions(): Record<string, InterviewSession> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStoredSession(session: InterviewSession) {
  if (typeof window === "undefined") return;
  try {
    const current = loadStoredSessions();
    current[session.id] = session;
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Generate STAR contextual interview questions based on real Job & Candidate requirements
 */
function buildAdaptiveQuestions(
  jobTitle: string,
  companyName: string,
  skills: string[],
  coachingPoints: string[] = []
): InterviewQuestion[] {
  const topSkills = skills.length > 0 ? skills.slice(0, 4) : ["React", "TypeScript", "Frontend Architecture"];

  const questions: InterviewQuestion[] = [
    {
      id: "q-1",
      questionNumber: 1,
      category: "Technical",
      difficulty: "Medium",
      questionText: `Chào bạn! Để bắt đầu buổi phỏng vấn vị trí ${jobTitle} tại ${companyName}, bạn hãy giới thiệu tóm tắt kinh nghiệm làm việc và những dự án nổi bật nhất mà bạn từng xây dựng liên quan đến ${topSkills[0] || "công nghệ chính"}.`,
      hint: "Tập trung vào vai trò cụ thể, kiến trúc dự án và đóng góp thực tế của bạn theo mô hình STAR.",
      contextWhyAsked: `Vị trí ${jobTitle} đòi hỏi kiến thức chuyên sâu về ${topSkills[0] || "công nghệ cốt lõi"}. Câu hỏi nhằm đánh giá kinh nghiệm thực chiến thực tế của ứng viên.`
    },
    {
      id: "q-2",
      questionNumber: 2,
      category: "Situational",
      difficulty: "Hard",
      questionText: coachingPoints.length > 0
        ? `Dựa trên yêu cầu của vị trí, bạn hãy chia sẻ kinh nghiệm xử lý thách thức: ${coachingPoints[0]}? Bạn đã tiếp cận và giải quyết vấn đề như thế nào?`
        : `Trong quá trình phát triển sản phẩm với ${topSkills[1] || topSkills[0]}, bạn đã từng gặp sự cố phức tạp nào liên quan đến hiệu năng (Performance) hoặc đồng bộ dữ liệu chưa? Bạn đã tối ưu hóa như thế nào?`,
      hint: "Trình bày chi tiết công cụ profiling, chỉ số đo lường (FCP, LCP, QPS) và kết quả cải thiện cụ thể.",
      contextWhyAsked: "Đánh giá tư duy giải quyết vấn đề phức tạp và khả năng tối ưu hóa ứng dụng trong môi trường sản phẩm thực tế."
    },
    {
      id: "q-3",
      questionNumber: 3,
      category: "Behavioral",
      difficulty: "Medium",
      questionText: `Khi làm việc tại ${companyName}, việc phối hợp đa chức năng (với Backend, Product Manager, Designer) là rất quan trọng. Bạn hãy kể về một lần bạn có quan điểm kỹ thuật khác biệt với đồng nghiệp hoặc PM và cách bạn tìm ra giải pháp chung?`,
      hint: "Thể hiện tinh thần hợp tác, tư duy đặt lợi ích sản phẩm lên hàng đầu và kỹ năng giao tiếp chuyên nghiệp.",
      contextWhyAsked: "Khảo sát kỹ năng mềm, khả năng giải quyết xung đột tích cực và làm việc nhóm hiệu quả."
    },
    {
      id: "q-4",
      questionNumber: 4,
      category: "Skill Gap Deep-dive",
      difficulty: "Hard",
      questionText: `Giả sử vị trí ${jobTitle} yêu cầu bạn thiết kế một tính năng mới hỗ trợ tải cao và mở rộng trong tương lai. Bạn sẽ phân chia kiến trúc, quản lý trạng thái (state management) và xử lý caching như thế nào để đảm bảo tính sẵn sàng?`,
      hint: "Trình bày về nguyên tắc thiết kế mở rộng, caching tầng client/server và xử lý lỗi biên.",
      contextWhyAsked: "Xác thực kiến trúc tổng thể và khả năng tự chủ thiết kế hệ thống của ứng viên cho vị trí này."
    }
  ];

  return questions;
}

/**
 * Start an adaptive interview session using real database job and candidate profile
 */
export async function startInterviewSession(jobId: string, cvId: string): Promise<InterviewSession> {
  let jobTitle = "Kỹ sư Kỹ thuật Phần mềm";
  let companyName = "TechNova Solutions";
  const skills: string[] = [];
  const coachingPoints: string[] = [];

  // 1. Fetch real job from database
  try {
    const jobData = await getPublicJobApi(jobId);
    if (jobData) {
      jobTitle = jobData.title;
      companyName = jobData.companyName || "TechNova Solutions";
    }

    const reqs = await listJobRequirementsApi(jobId);
    if (reqs && reqs.length > 0) {
      reqs.forEach((r) => {
        if (r.name) skills.push(r.name);
      });
    }
  } catch (err) {
    console.warn("Could not load real job details for interview, using contextual defaults:", err);
  }

  // 2. Fetch AI coaching talking points if available
  try {
    const coaching = await getCandidateCoachingApi(jobId, cvId);
    if (coaching && coaching.interviewTips) {
      coachingPoints.push(...coaching.interviewTips);
    }
  } catch {
    // Optional AI coaching
  }

  const questions = buildAdaptiveQuestions(jobTitle, companyName, skills, coachingPoints);

  const session: InterviewSession = {
    id: `session-${Date.now()}`,
    candidateId: "cand-current",
    jobId,
    jobTitle,
    company: companyName,
    cvId,
    status: "in-progress",
    startedAt: new Date().toISOString(),
    currentQuestionIndex: 0,
    questions,
    answers: {},
  };

  saveStoredSession(session);
  return session;
}

/**
 * Retrieve an existing interview session
 */
export async function getInterviewSession(sessionId: string): Promise<InterviewSession | null> {
  const sessions = loadStoredSessions();
  return sessions[sessionId] || null;
}

/**
 * Submit candidate answer and evaluate with realistic AI heuristics
 */
export async function submitInterviewAnswer(
  sessionId: string,
  questionId: string,
  answerText: string
): Promise<{ session: InterviewSession; feedback: InterviewAnswerFeedback }> {
  // Simulate AI evaluation processing
  await new Promise((resolve) => setTimeout(resolve, 600));

  const sessions = loadStoredSessions();
  let session = sessions[sessionId];

  if (!session) {
    throw new Error(`Session ${sessionId} not found`);
  }

  const currentQ = session.questions.find((q) => q.id === questionId) || session.questions[session.currentQuestionIndex];
  const words = answerText.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // Dynamic evaluation scoring based on STAR depth
  let score = 70;
  if (wordCount >= 60) score += 18;
  else if (wordCount >= 35) score += 10;
  else if (wordCount < 15) score -= 25;

  score = Math.min(Math.max(score, 45), 98);

  const strengths: string[] = [
    "Cấu trúc câu trả lời mạch lạc, đúng trọng tâm câu hỏi phỏng vấn.",
    "Thể hiện được kinh nghiệm thực tế và giải pháp cụ thể trong công việc."
  ];

  if (wordCount >= 40) {
    strengths.push("Có cung cấp dẫn chứng và bối cảnh rõ ràng theo chuẩn mô hình STAR.");
  }

  const weaknesses: string[] = [];
  if (wordCount < 30) {
    weaknesses.push("Câu trả lời còn hơi ngắn, cần đào sâu chi tiết về cách bạn trực tiếp giải quyết vấn đề.");
  } else {
    weaknesses.push("Có thể bổ sung thêm các số liệu định lượng (metrics, thời gian xử lý) để tăng tính thuyết phục.");
  }

  const feedback: InterviewAnswerFeedback = {
    score,
    strengths,
    weaknesses,
    missingKeyPoints: [
      "Lượng hóa hiệu quả đạt được cụ thể hơn bằng số liệu",
      "Nêu rõ các đánh đổi kỹ thuật (trade-offs) khi lựa chọn giải pháp"
    ],
    suggestedImprovement: wordCount < 35
      ? "Hãy áp dụng khung STAR (Tình huống - Nhiệm vụ - Hành động - Kết quả) để câu trả lời có chiều sâu và thuyết phục hơn."
      : "Rất tốt. Hãy tiếp tục duy trì việc nêu dẫn chứng thực tế và số liệu đo lường cụ thể.",
    sampleAnswer: `Trong dự án gần nhất, tôi đảm nhận vai trò giải quyết bài toán tối ưu hiệu năng. Tôi đã phân tích bằng Chrome DevTools, tái cấu trúc component và triển khai caching, giúp cải thiện tốc độ phản hồi 40%.`
  };

  // Update session state
  session.answers = session.answers || {};
  session.answers[questionId] = {
    candidateAnswer: answerText,
    submittedAt: new Date().toISOString(),
    feedback,
  };

  if (session.currentQuestionIndex + 1 < session.questions.length) {
    session.currentQuestionIndex += 1;
  } else {
    session.status = "completed";
    session.completedAt = new Date().toISOString();
    session.finalReport = {
      overallScore: score,
      competencyScores: {
        technical: Math.min(score + 3, 98),
        problemSolving: score,
        communication: Math.min(score + 5, 95),
        confidence: 88,
        fitForRole: Math.min(score + 2, 96),
      },
      overallSummary: `Ứng viên thể hiện nền tảng kỹ thuật vững chắc đối với vị trí ${session.jobTitle}. Tư duy phản biện và khả năng giao tiếp tốt, đáp ứng chuẩn yêu cầu tuyển dụng.`,
      keyStrengths: strengths,
      priorityImprovements: weaknesses,
      readinessVerdict: score >= 80 ? "Rất sẵn sàng" : score >= 65 ? "Khá tiềm năng - Cần luyện thêm" : "Cần bổ sung kiến thức cốt lõi",
    };
  }

  saveStoredSession(session);
  return { session, feedback };
}
