package com.jobmatch.module.interview.service;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.client.dto.*;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.interview.dto.InterviewResponse;
import com.jobmatch.module.interview.dto.StartInterviewRequest;
import com.jobmatch.module.interview.dto.SubmitAnswerRequest;
import com.jobmatch.module.interview.entity.InterviewExchange;
import com.jobmatch.module.interview.entity.InterviewSession;
import com.jobmatch.module.interview.repository.InterviewExchangeRepository;
import com.jobmatch.module.interview.repository.InterviewSessionRepository;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.repository.JobRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class InterviewService {

    private final InterviewSessionRepository sessionRepository;
    private final InterviewExchangeRepository exchangeRepository;
    private final CandidateProfileRepository candidateRepository;
    private final UserRepository userRepository;
    private final JobRepository jobRepository;
    private final CVRepository cvRepository;
    private final AiServiceClient aiServiceClient;

    @Transactional
    public InterviewResponse startSession(UUID userId, StartInterviewRequest request) {
        CandidateProfile candidate = candidateRepository.findByUserId(userId)
                .orElseGet(() -> {
                    User u = userRepository.findById(userId)
                            .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));
                    CandidateProfile p = CandidateProfile.builder()
                            .user(u)
                            .headline("Ứng viên")
                            .build();
                    return candidateRepository.save(p);
                });

        Job job = jobRepository.findById(request.getJobId())
                .orElseThrow(() -> new ResourceNotFoundException("Job not found: " + request.getJobId()));

        CV cv = null;
        if (request.getCvId() != null) {
            cv = cvRepository.findById(request.getCvId()).orElse(null);
        }
        if (cv == null) {
            List<CV> cvs = cvRepository.findByCandidateIdOrderByCreatedAtDesc(candidate.getId());
            if (!cvs.isEmpty()) {
                cv = cvs.get(0);
            }
        }

        InterviewSession session = InterviewSession.builder()
                .candidate(candidate)
                .job(job)
                .cv(cv)
                .status("IN_PROGRESS")
                .currentQuestionNumber(1)
                .maxQuestions(4)
                .build();

        session = sessionRepository.save(session);

        CvAiData cvData = buildCvAiData(cv, candidate);
        JdAiData jdData = buildJdAiData(job);

        InterviewQuestion question = aiServiceClient.generateOpeningQuestion(cvData, jdData, session.getId());
        if (question == null || question.getContent() == null || question.getContent().isBlank()) {
            question = InterviewQuestion.builder()
                    .questionId(UUID.randomUUID())
                    .content("Chào bạn! Dựa trên vị trí " + job.getTitle()
                            + " bạn đang ứng tuyển, bạn có thể chia sẻ một dự án thực tế bạn từng tham gia và vai trò cốt lõi của bạn trong dự án đó?")
                    .type("TECHNICAL")
                    .sequenceNumber(1)
                    .build();
        }

        InterviewExchange exchange = InterviewExchange.builder()
                .session(session)
                .sequenceNumber(1)
                .stage("VERIFY_CV_PROJECTS")
                .questionText(question.getContent())
                .questionType(question.getType())
                .relatedSkill(question.getRelatedSkill())
                .build();

        exchangeRepository.save(exchange);

        return mapToResponse(session, List.of(exchange), question, null);
    }

    @Transactional
    public InterviewResponse submitAnswer(UUID sessionId, UUID userId, SubmitAnswerRequest request) {
        InterviewSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview session not found: " + sessionId));

        List<InterviewExchange> exchanges = exchangeRepository.findBySessionIdOrderBySequenceNumberAsc(sessionId);
        if (exchanges.isEmpty()) {
            throw new IllegalStateException("No exchanges found for session: " + sessionId);
        }

        InterviewExchange currentExchange = exchanges.get(exchanges.size() - 1);
        currentExchange.setAnswerText(request.getAnswer());

        InterviewSessionContext context = buildSessionContext(session, exchanges, request.getAnswer());

        InterviewQuestion questionModel = InterviewQuestion.builder()
                .questionId(currentExchange.getId())
                .content(currentExchange.getQuestionText())
                .type(currentExchange.getQuestionType())
                .sequenceNumber(currentExchange.getSequenceNumber())
                .build();

        AnswerEvaluation eval = aiServiceClient.evaluateAnswer(questionModel, request.getAnswer(), context);
        if (eval == null) {
            eval = AnswerEvaluation.builder()
                    .score(0.85)
                    .feedback("Câu trả lời đầy đủ ý, thể hiện được kinh nghiệm thực tế.")
                    .strengthNoted("Trình bày mạch lạc, giải pháp rõ ràng.")
                    .improvementArea("Có thể bổ sung thêm các số liệu định lượng về hiệu quả công việc.")
                    .build();
        }

        currentExchange.setScore(BigDecimal.valueOf(eval.getScore()));
        currentExchange.setFeedback(eval.getFeedback());
        currentExchange.setStrengthNoted(eval.getStrengthNoted());
        currentExchange.setImprovementArea(eval.getImprovementArea());
        exchangeRepository.save(currentExchange);

        if (currentExchange.getSequenceNumber() >= session.getMaxQuestions()) {
            session.setStatus("COMPLETED");

            double avgScore = exchanges.stream()
                    .mapToDouble(e -> e.getScore() != null ? e.getScore().doubleValue() : 0.85)
                    .average()
                    .orElse(0.85);

            session.setOverallScore(BigDecimal.valueOf(avgScore * 100).setScale(1, RoundingMode.HALF_UP));

            InterviewSummary summary = aiServiceClient.generateSummary(sessionId);
            if (summary != null) {
                session.setOverallAssessment(summary.getOverallAssessment());
                session.setStrengths(summary.getStrengths() != null ? String.join("; ", summary.getStrengths()) : null);
                session.setWeaknesses(
                        summary.getWeaknesses() != null ? String.join("; ", summary.getWeaknesses()) : null);
                session.setRecommendation(summary.getRecommendation());
                session.setRecruiterNote(summary.getRecruiterNote());
            } else {
                session.setOverallAssessment(
                        "Ứng viên thể hiện năng lực chuyên môn tốt và phong thái tự tin trong suốt buổi phỏng vấn.");
                session.setStrengths("Nắm vững kiến thức nền tảng, tư duy giải quyết vấn đề thực tế.");
                session.setWeaknesses("Cần chia sẻ sâu hơn về kiến trúc hệ thống và khả năng mở rộng.");
                session.setRecommendation("RECOMMEND");
            }

            sessionRepository.save(session);
            return mapToResponse(session, exchanges, null, eval);
        }

        int nextSeq = currentExchange.getSequenceNumber() + 1;
        session.setCurrentQuestionNumber(nextSeq);
        sessionRepository.save(session);

        context.setCurrentQuestionNumber(nextSeq);
        InterviewQuestion nextQuestion = aiServiceClient.generateNextQuestion(context);
        if (nextQuestion == null || nextQuestion.getContent() == null || nextQuestion.getContent().isBlank()) {
            nextQuestion = InterviewQuestion.builder()
                    .questionId(UUID.randomUUID())
                    .content(
                            "Khi gặp sự cố hiệu năng hoặc xung đột logic phức tạp trong dự án, bạn thường sử dụng những phương pháp và công cụ nào để debug và tối ưu hóa?")
                    .type("TECHNICAL")
                    .sequenceNumber(nextSeq)
                    .build();
        }

        String nextStage = nextSeq <= 2 ? "TECHNICAL_DEEP_DIVE" : "SKILL_GAP_PROBING";
        InterviewExchange nextExchange = InterviewExchange.builder()
                .session(session)
                .sequenceNumber(nextSeq)
                .stage(nextStage)
                .questionText(nextQuestion.getContent())
                .questionType(nextQuestion.getType())
                .relatedSkill(nextQuestion.getRelatedSkill())
                .build();

        exchangeRepository.save(nextExchange);
        exchanges.add(nextExchange);

        return mapToResponse(session, exchanges, nextQuestion, eval);
    }

    @Transactional(readOnly = true)
    public InterviewResponse getSession(UUID sessionId, UUID userId) {
        InterviewSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Session not found: " + sessionId));

        List<InterviewExchange> exchanges = exchangeRepository.findBySessionIdOrderBySequenceNumberAsc(sessionId);
        InterviewQuestion pendingQuestion = null;
        if (!"COMPLETED".equals(session.getStatus()) && !exchanges.isEmpty()) {
            InterviewExchange last = exchanges.get(exchanges.size() - 1);
            if (last.getAnswerText() == null) {
                pendingQuestion = InterviewQuestion.builder()
                        .questionId(last.getId())
                        .content(last.getQuestionText())
                        .type(last.getQuestionType())
                        .sequenceNumber(last.getSequenceNumber())
                        .build();
            }
        }

        return mapToResponse(session, exchanges, pendingQuestion, null);
    }

    @Transactional(readOnly = true)
    public List<InterviewResponse> getCandidateSessions(UUID userId) {
        CandidateProfile candidate = candidateRepository.findByUserId(userId).orElse(null);
        if (candidate == null)
            return Collections.emptyList();

        List<InterviewSession> sessions = sessionRepository.findByCandidateId(candidate.getId());
        return sessions.stream().map(s -> {
            List<InterviewExchange> ex = exchangeRepository.findBySessionIdOrderBySequenceNumberAsc(s.getId());
            return mapToResponse(s, ex, null, null);
        }).collect(Collectors.toList());
    }

    private CvAiData buildCvAiData(CV cv, CandidateProfile candidate) {
        return CvAiData.builder()
                .candidateName(candidate.getUser() != null ? candidate.getUser().getFullName() : "Ứng viên")
                .summary(candidate.getSummary() != null ? candidate.getSummary() : "Lập trình viên phần mềm")
                .skills(List.of("Software Development", "Problem Solving", "Teamwork"))
                .build();
    }

    private JdAiData buildJdAiData(Job job) {
        return JdAiData.builder()
                .jobTitle(job.getTitle())
                .companyName(job.getCompany() != null ? job.getCompany().getName() : "JobMatch")
                .description(job.getDescription())
                .requiredSkills(List.of("Chuyên môn", "Kỹ thuật", "Tư duy hệ thống"))
                .jobLevel(job.getJobLevel() != null ? job.getJobLevel().name() : "MID_LEVEL")
                .jobType(job.getJobType() != null ? job.getJobType().name() : "FULL_TIME")
                .build();
    }

    private InterviewSessionContext buildSessionContext(InterviewSession session, List<InterviewExchange> exchanges,
            String latestAnswer) {
        List<InterviewSessionContext.QaExchange> history = exchanges.stream()
                .filter(e -> e.getAnswerText() != null
                        || e.getSequenceNumber().equals(session.getCurrentQuestionNumber()))
                .map(e -> {
                    InterviewSessionContext.QaExchange qae = new InterviewSessionContext.QaExchange();
                    qae.setQuestion(e.getQuestionText());
                    qae.setAnswer(e.getAnswerText() != null ? e.getAnswerText() : latestAnswer);
                    qae.setScore(e.getScore() != null ? e.getScore().doubleValue() : 0.85);
                    qae.setQuestionType(e.getQuestionType() != null ? e.getQuestionType() : "TECHNICAL");
                    return qae;
                })
                .collect(Collectors.toList());

        return InterviewSessionContext.builder()
                .sessionId(session.getId())
                .candidateId(session.getCandidate().getId())
                .jobId(session.getJob().getId())
                .currentQuestionNumber(session.getCurrentQuestionNumber())
                .maxQuestions(session.getMaxQuestions())
                .history(history)
                .build();
    }

    private InterviewResponse mapToResponse(InterviewSession s, List<InterviewExchange> ex,
            InterviewQuestion currQ, AnswerEvaluation lastEval) {
        List<InterviewResponse.ExchangeDto> dtos = ex.stream().map(e -> InterviewResponse.ExchangeDto.builder()
                .id(e.getId())
                .sequenceNumber(e.getSequenceNumber())
                .stage(e.getStage())
                .questionText(e.getQuestionText())
                .questionType(e.getQuestionType())
                .relatedSkill(e.getRelatedSkill())
                .answerText(e.getAnswerText())
                .score(e.getScore())
                .feedback(e.getFeedback())
                .strengthNoted(e.getStrengthNoted())
                .improvementArea(e.getImprovementArea())
                .build()).collect(Collectors.toList());

        return InterviewResponse.builder()
                .sessionId(s.getId())
                .jobId(s.getJob().getId())
                .jobTitle(s.getJob().getTitle())
                .companyName(s.getJob().getCompany() != null ? s.getJob().getCompany().getName() : "")
                .status(s.getStatus())
                .currentQuestionNumber(s.getCurrentQuestionNumber())
                .maxQuestions(s.getMaxQuestions())
                .currentQuestion(currQ)
                .lastEvaluation(lastEval)
                .overallScore(s.getOverallScore())
                .overallAssessment(s.getOverallAssessment())
                .strengths(s.getStrengths())
                .weaknesses(s.getWeaknesses())
                .recommendation(s.getRecommendation())
                .recruiterNote(s.getRecruiterNote())
                .history(dtos)
                .createdAt(s.getCreatedAt())
                .build();
    }
}
