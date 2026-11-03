package com.jobmatch.module.application.entity;

import com.jobmatch.module.candidate.entity.CV;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.UUID;

@Entity
@Table(name = "application_matches")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ApplicationMatch {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "application_id", nullable = false, unique = true)
    private Application application;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cv_id", nullable = false)
    private CV cv;

    @Column(name = "overall_score", nullable = false, precision = 5, scale = 4)
    private BigDecimal overallScore;

    @Column(name = "skill_score", nullable = false, precision = 5, scale = 4)
    private BigDecimal skillScore;

    @Column(name = "experience_score", nullable = false, precision = 5, scale = 4)
    private BigDecimal experienceScore;

    @Column(name = "education_score", precision = 5, scale = 4)
    private BigDecimal educationScore;

    @Column(name = "explanation", columnDefinition = "TEXT")
    private String explanation;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "matched_skills", columnDefinition = "jsonb")
    @Builder.Default
    private java.util.List<String> matchedSkills = new java.util.ArrayList<>();

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "missing_skills", columnDefinition = "jsonb")
    @Builder.Default
    private java.util.List<String> missingSkills = new java.util.ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private ZonedDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private ZonedDateTime updatedAt;
}
