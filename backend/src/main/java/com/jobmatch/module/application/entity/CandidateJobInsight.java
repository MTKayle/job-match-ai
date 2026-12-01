package com.jobmatch.module.application.entity;

import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.recruitment.entity.Job;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.UUID;

@Entity
@Table(name = "candidate_job_insights")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CandidateJobInsight {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "candidate_id", nullable = false)
    private CandidateProfile candidate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cv_id", nullable = false)
    private CV cv;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "job_id", nullable = false)
    private Job job;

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

    @Column(name = "match_score", nullable = false, precision = 5, scale = 4)
    private BigDecimal matchScore;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "strengths", columnDefinition = "jsonb", nullable = false)
    @Builder.Default
    private String strengths = "[]";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "skill_gaps", columnDefinition = "jsonb", nullable = false)
    @Builder.Default
    private String skillGaps = "[]";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "cv_customization_tips", columnDefinition = "jsonb", nullable = false)
    @Builder.Default
    private String cvCustomizationTips = "[]";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "interview_talking_points", columnDefinition = "jsonb", nullable = false)
    @Builder.Default
    private String interviewTalkingPoints = "[]";

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private ZonedDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private ZonedDateTime updatedAt;
}
