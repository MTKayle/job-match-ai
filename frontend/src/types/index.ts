export type UserRole = "candidate" | "recruiter" | "admin";

export type WorkplaceType = "On-site" | "Hybrid" | "Remote";
export type EmploymentType = "Full-time" | "Part-time" | "Contract" | "Internship";
export type ExperienceLevel = string;

export interface Job {
  id: string;
  title: string;
  company: string;
  companyLogo: string;
  companyTagline?: string;
  location: string;
  workplaceType: WorkplaceType;
  employmentType: EmploymentType;
  experienceLevel: ExperienceLevel;
  experienceMin?: number;
  experienceMax?: number;
  minSalary?: number;
  maxSalary?: number;
  currency: string;
  description: string;
  roleSummary?: string;
  responsibilities: string[];
  requirements: string[];
  skillsRequired: string[];
  skillsPreferred: string[];
  benefits: string[];
  postedDate: string;
  deadline: string;
  recruiterId: string;
  applicantsCount: number;
  isFeatured?: boolean;
  companyName?: string;
  salaryMin?: number;
  salaryMax?: number;
  applicantCount?: number;
  status?: string;
}

export interface MatchBreakdown {
  overallScore: number;
  categoryScores?: {
    skills: number;
    experience: number;
    education?: number | null;
    certifications?: number;
    language?: number;
  };
  educationStatus?: string;
  matchedSkills: string[];
  missingSkills: string[]; // Skill Gap
  relevantExperienceSummary: string;
  explanation: string; // LLM rationale
  skillGapAnalysis: {
    missingSkill: string;
    importance: "High" | "Medium" | "Low";
    recommendation: string;
  }[];
  interviewPreparationTips: string[];
}

export interface CV {
  id: string;
  candidateId: string;
  title: string;
  fileName: string;
  fileSize: string;
  uploadedAt: string;
  isPrimary: boolean;
  pdfUrl?: string;
  templateId?: string;
  accentColor?: string;
  version?: number;
  status?: "ACTIVE" | "UPLOADED" | "ARCHIVED";
  aiProcessingStatus?: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  source?: "upload" | "builder";
  extractedData: {
    fullName: string;
    email: string;
    phone: string;
    title: string;
    location: string;
    summary: string;
    avatar?: string;
    website?: string;
    linkedin?: string;
    github?: string;
    skills: string[];
    experience: {
      role: string;
      company: string;
      duration: string;
      description: string[];
    }[];
    education: {
      degree: string;
      institution: string;
      year: string;
      gpa?: string;
    }[];
    certifications: string[];
    languages: string[];
    projects?: {
      name: string;
      role?: string;
      duration?: string;
      technologies?: string;
      tech?: string;
      description: string;
      link?: string;
    }[];
  };
}

export type ApplicationStatus = "Applied" | "Screening" | "Interview" | "Offered" | "Rejected";

export interface Application {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  companyLogo: string;
  candidateId: string;
  candidateName: string;
  candidateAvatar: string;
  candidateEmail: string;
  candidateHeadline?: string;
  candidateLocation?: string;
  candidateSummary?: string;
  candidateSkills?: string[];
  cvId: string;
  cvTitle: string;
  appliedAt: string;
  status: ApplicationStatus;
  matchScore: number;
  skillScore?: number;
  experienceScore?: number;
  educationScore?: number;
  matchExplanation?: string;
  matchedSkills?: string[];
  missingSkills?: string[];
  cvMetadata?: any;
  notes?: string;
  isLocked?: boolean;
}

export interface CandidateDeepMatchResult {
  id?: string;
  candidateId?: string;
  candidate_id?: string;
  jobId?: string;
  job_id?: string;
  cvId?: string;
  cv_id?: string;
  jdVersion?: number;
  jd_version?: number;
  matchScore: number;
  match_score?: number;
  strengths: string[];
  core_strengths?: string[];
  skillGaps: string[];
  skill_gaps?: string[];
  cvCustomizationTips?: string[];
  cv_customization_tips?: string[];
  interviewTips?: string[];
  interviewTalkingPoints?: string[];
  interview_talking_points?: string[];
  preparationAdvice?: string;
  cached?: boolean;
}
export interface RecruiterRiskAnalysis {
  overallRiskLevel?: "LOW" | "MEDIUM" | "HIGH" | string;
  risk_level?: string;
  risks?: string[];
  red_flags?: string[];
  mitigations?: string[];
  technical_depth_gaps?: string[];
  job_hopping_risk?: string;
}

export interface SuggestedInterviewQuestion {
  question: string;
  purpose: string;
  expectedAnswerPoints?: string[];
  expected_answer_criteria?: string;
}

export interface RecruiterDeepMatchResult {
  id?: string;
  recruiterId?: string;
  recruiter_id?: string;
  applicationId?: string;
  application_id?: string;
  jobId?: string;
  job_id?: string;
  cvId?: string;
  cv_id?: string;
  jdVersion?: number;
  jd_version?: number;
  hiringRecommendation?: "STRONG_HIRE" | "HIRE" | "HOLD" | "REJECT" | string;
  hiring_recommendation?: string;
  riskAnalysis?: RecruiterRiskAnalysis;
  risk_analysis?: RecruiterRiskAnalysis;
  technicalFitSummary?: string;
  technical_fit_summary?: string;
  suggestedInterviewQuestions?: SuggestedInterviewQuestion[];
  suggested_interview_questions?: SuggestedInterviewQuestion[];
  isStale?: boolean;
  is_stale?: boolean;
  cached?: boolean;
}

export type QuestionCategory = "Technical" | "Behavioral" | "Situational" | "Skill Gap Deep-dive";
export type QuestionDifficulty = "Easy" | "Medium" | "Hard";

export interface InterviewQuestion {
  id: string;
  questionNumber: number;
  questionText: string;
  category: QuestionCategory;
  targetSkill?: string;
  difficulty: QuestionDifficulty;
  hint: string;
  contextWhyAsked: string; // LLM explanation why this was asked based on CV/JD/Gap
}

export interface InterviewAnswerFeedback {
  score: number; // 0 - 100
  strengths: string[];
  weaknesses: string[];
  missingKeyPoints: string[];
  suggestedImprovement: string;
  sampleAnswer: string;
}

export interface InterviewSession {
  id: string;
  candidateId: string;
  jobId: string;
  jobTitle: string;
  company: string;
  cvId: string;
  status: "configuring" | "in-progress" | "completed";
  startedAt: string;
  completedAt?: string;
  currentQuestionIndex: number;
  questions: InterviewQuestion[];
  answers: Record<string, {
    candidateAnswer: string;
    submittedAt: string;
    feedback: InterviewAnswerFeedback;
  }>;
  finalReport?: {
    overallScore: number;
    competencyScores: {
      technical: number;
      problemSolving: number;
      communication: number;
      confidence: number;
      fitForRole: number;
    };
    overallSummary: string;
    keyStrengths: string[];
    priorityImprovements: string[];
    readinessVerdict: "Rất sẵn sàng" | "Khá tiềm năng - Cần luyện thêm" | "Cần bổ sung kiến thức cốt lõi";
  };
}

export interface CandidateExperienceItem {
  id?: string;
  role: string;
  company: string;
  duration?: string;
  years?: number;
  description?: string;
}

export interface CandidateEducationItem {
  id?: string;
  institution: string;
  degree: string;
  fieldOfStudy?: string;
  year?: string;
  gpa?: string;
}

export interface CandidateUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar: string;
  title: string;
  bio: string;
  location: string;
  primaryCvId: string;
  savedJobIds: string[];
  skills?: string[];
  experiences?: CandidateExperienceItem[];
  educations?: CandidateEducationItem[];
}

export interface RecruiterUser {
  id: string;
  name: string;
  email: string;
  avatar: string;
  companyId?: string;
  companyName: string;
  companyLogo: string;
  companyWebsite: string;
}

export interface AppNotification {
  id: string;
  recipientRole: "candidate" | "recruiter" | "admin" | "all";
  type: "application_received" | "status_updated" | "match_ready" | "system";
  title: string;
  desc: string;
  time: string;
  timestamp: number;
  unread: boolean;
  link?: string;
  candidateName?: string;
  jobTitle?: string;
  jobId?: string;
  matchScore?: number;
}

export * from "./interview";

export interface AdminStats {
  totalUsers: number;
  totalCandidates: number;
  totalRecruiters: number;
  totalAdmins: number;
  candidateCount?: number;
  recruiterCount?: number;
  adminCount?: number;
  activeUsers: number;
  lockedUsers?: number;
  totalJobs: number;
  activeJobs?: number;
  publishedJobs: number;
  draftJobs: number;
  closedJobs: number;
  archivedJobs?: number;
  totalApplications: number;
  totalCompanies: number;
  totalCvs?: number;
  aiCompletedCvs?: number;
  averageMatchScore: number;
  applicationStatusBreakdown?: Record<string, number>;
  recentActivities?: {
    id: string;
    type: string;
    title: string;
    description: string;
    timestamp: string;
  }[];
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  detail?: string;
  planId?: string;
  planName?: string;
  planTier?: string;
}

export interface AdminJob {
  id: string;
  title: string;
  companyId?: string;
  companyName: string;
  createdByName?: string;
  createdByEmail?: string;
  location?: string;
  jobType?: string;
  jobLevel?: string;
  experienceMin?: number;
  experienceMax?: number;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  status: "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";
  isActive: boolean;
  aiProcessingStatus?: string;
  closesOn?: string;
  applicantCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminJobDetail extends AdminJob {
  description: string;
  companyWebsite?: string;
  requirements: {
    name: string;
    category: string;
    isRequired: boolean;
    minimumYears?: number;
  }[];
}

export interface AdminCompany {
  id: string;
  name: string;
  website?: string;
  description?: string;
  totalJobs: number;
  activeJobs: number;
  draftJobs?: number;
  totalApplications?: number;
  recruiterCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminApplication {
  id: string;
  candidateId?: string;
  candidateName: string;
  candidateEmail: string;
  jobId?: string;
  jobTitle: string;
  companyId?: string;
  companyName: string;
  status: "APPLIED" | "SCREENING" | "SHORTLISTED" | "INTERVIEW" | "ACCEPTED" | "REJECTED";
  isLocked: boolean;
  matchScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  cvOriginalName?: string;
  cvId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserQuotaItem {
  featureKey: string;
  periodRemaining: number;
  addonRemaining: number;
  periodType: string;
  periodResetAt?: string;
}

export interface AdminUserProfile {
  userId: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  candidateProfileId?: string;
  headline?: string;
  location?: string;
  summary?: string;
  phone?: string;
  skills?: string[];
  experiences?: {
    title: string;
    companyName: string;
    startedOn?: string;
    endedOn?: string;
    description?: string;
  }[];
  educations?: {
    institution: string;
    degree?: string;
    fieldOfStudy?: string;
    startedOn?: string;
    endedOn?: string;
  }[];
  cvs?: {
    id: string;
    originalFilename: string;
    status?: string;
    aiProcessingStatus?: string;
    createdAt?: string;
  }[];
  recruiterProfileId?: string;
  recruiterTitle?: string;
  companyId?: string;
  companyName?: string;
  companyWebsite?: string;
  companyDescription?: string;
  totalJobsPosted?: number;
  planId?: string;
  planName?: string;
  planTier?: string;
  planExpiresAt?: string;
  quotas?: AdminUserQuotaItem[];
}

export interface AdminSkillMarket {
  skillName: string;
  category: string;
  demandJobCount: number;
  supplyCandidateCount: number;
}
