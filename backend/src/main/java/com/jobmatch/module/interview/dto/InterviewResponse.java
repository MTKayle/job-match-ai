package com.jobmatch.module.interview.dto;

import com.jobmatch.core.client.dto.AnswerEvaluation;
import com.jobmatch.core.client.dto.InterviewQuestion;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InterviewResponse {

    private UUID sessionId;
    private UUID jobId;
    private String jobTitle;
    private String companyName;
    private String status;
    private int currentQuestionNumber;
    private int maxQuestions;
    private InterviewQuestion currentQuestion;
    private AnswerEvaluation lastEvaluation;
    private BigDecimal overallScore;
    private String overallAssessment;
    private String strengths;
    private String weaknesses;
    private String recommendation;
    private String recruiterNote;
    private List<ExchangeDto> history;
    private ZonedDateTime createdAt;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ExchangeDto {
        private UUID id;
        private int sequenceNumber;
        private String stage;
        private String questionText;
        private String questionType;
        private String relatedSkill;
        private String answerText;
        private BigDecimal score;
        private String feedback;
        private String strengthNoted;
        private String improvementArea;
    }
}

