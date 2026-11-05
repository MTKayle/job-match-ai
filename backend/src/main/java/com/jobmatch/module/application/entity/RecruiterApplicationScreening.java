package com.jobmatch.module.application.entity;

import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.recruitment.entity.Job;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

import java.time.ZonedDateTime;
import java.util.UUID;

@Entity
@Table(name = "recruiter_application_screenings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RecruiterApplicationScreening {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recruiter_id", nullable = false)
    private User recruiter;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "application_id", nullable = false)
    private Application application;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "job_id", nullable = false)
    private Job job;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cv_id")
    private CV cv;

    @Column(name = "jd_version", nullable = false)
    @Builder.Default
    private Integer jdVersion = 1;

    @Column(name = "locale", nullable = false, length = 10)
    @Builder.Default
    private String locale = "vi";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "translations", columnDefinition = "jsonb", nullable = false)
    @Builder.Default
    private String translations = "{}";

    @Column(name = "hiring_recommendation", nullable = false, length = 50)
    private String hiringRecommendation;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "risk_analysis", columnDefinition = "jsonb", nullable = false)
    @Builder.Default
    private String riskAnalysis = "{}";

    @Column(name = "technical_fit_summary", nullable = false, columnDefinition = "TEXT")
    private String technicalFitSummary;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "suggested_interview_questions", columnDefinition = "jsonb", nullable = false)
    @Builder.Default
    private String suggestedInterviewQuestions = "[]";

    @Column(name = "is_stale", nullable = false)
    @Builder.Default
    private Boolean isStale = false;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private ZonedDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private ZonedDateTime updatedAt;
}
