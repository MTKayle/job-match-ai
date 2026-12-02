package com.jobmatch.module.candidate.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.module.candidate.dto.RecommendedJobResponse;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

/**
 * Direct PostgreSQL reader for precomputed FastMatch recommendations.
 * Eliminates internal HTTP hop and dependency on ai-service availability.
 */
@Repository
@RequiredArgsConstructor
public class RecommendationQueryRepository {

    private final ObjectMapper objectMapper;

    @PersistenceContext
    private EntityManager entityManager;

    private static final String BASE_FILTER = """
            FROM recommendation_results r
            JOIN jobs j ON r.job_id = j.id
            LEFT JOIN companies c ON j.company_id = c.id
            WHERE r.candidate_id = :candidateId
              AND j.is_active = true
              AND j.job_status = 'PUBLISHED'
              AND (j.closes_on IS NULL OR j.closes_on >= CURRENT_DATE)
              AND j.created_at >= CURRENT_TIMESTAMP - INTERVAL '60 days'
              AND NOT EXISTS (
                  SELECT 1 FROM applications a
                  WHERE a.candidate_id = :candidateId
                    AND a.job_id = j.id
              )
            """;

    public Page<RecommendedJobResponse> findRecommendedJobs(UUID candidateId, Pageable pageable) {
        String countSql = "SELECT COUNT(*) " + BASE_FILTER;
        Query countQuery = entityManager.createNativeQuery(countSql);
        countQuery.setParameter("candidateId", candidateId);
        long total = ((Number) countQuery.getSingleResult()).longValue();
        if (total == 0) {
            return new PageImpl<>(Collections.emptyList(), pageable, 0);
        }

        String dataSql = """
                SELECT j.id,
                       j.company_id,
                       c.name AS company_name,
                       j.created_by AS created_by_id,
                       j.title,
                       j.description,
                       j.location,
                       CAST(j.job_status AS VARCHAR) AS job_status,
                       CAST(j.job_type AS VARCHAR) AS job_type,
                       CAST(j.job_level AS VARCHAR) AS job_level,
                       j.experience_min,
                       j.experience_max,
                       j.salary_min,
                       j.salary_max,
                       j.salary_currency,
                       j.is_active,
                       j.closes_on,
                       j.created_at,
                       j.updated_at,
                       r.score,
                       CAST(COALESCE(r.matched_skills_preview, '[]'::jsonb) AS TEXT) AS matched_skills_preview
                """ + BASE_FILTER + """
                ORDER BY r.score DESC, r.updated_at DESC
                LIMIT :limit OFFSET :offset
                """;

        Query dataQuery = entityManager.createNativeQuery(dataSql);
        dataQuery.setParameter("candidateId", candidateId);
        dataQuery.setParameter("limit", pageable.getPageSize());
        dataQuery.setParameter("offset", (int) pageable.getOffset());

        @SuppressWarnings("unchecked")
        List<Object[]> rows = dataQuery.getResultList();
        List<RecommendedJobResponse> items = new ArrayList<>(rows.size());
        for (Object[] row : rows) {
            items.add(mapRow(row));
        }
        return new PageImpl<>(items, pageable, total);
    }

    private RecommendedJobResponse mapRow(Object[] row) {
        return RecommendedJobResponse.builder()
                .id(toUuid(row[0]))
                .companyId(toUuid(row[1]))
                .companyName(toStr(row[2]))
                .createdById(toUuid(row[3]))
                .title(toStr(row[4]))
                .description(toStr(row[5]))
                .location(toStr(row[6]))
                .jobStatus(toStr(row[7]))
                .jobType(toStr(row[8]))
                .jobLevel(toStr(row[9]))
                .experienceMin(toInt(row[10]))
                .experienceMax(toInt(row[11]))
                .salaryMin(toInt(row[12]))
                .salaryMax(toInt(row[13]))
                .salaryCurrency(toStr(row[14]))
                .isActive(row[15] instanceof Boolean b ? b : Boolean.TRUE)
                .closesOn(toLocalDate(row[16]))
                .createdAt(toInstant(row[17]))
                .updatedAt(toInstant(row[18]))
                .score(toDouble(row[19]))
                .matchedSkills(parseSkills(toStr(row[20])))
                .build();
    }

    private UUID toUuid(Object val) {
        if (val == null) return null;
        return val instanceof UUID u ? u : UUID.fromString(val.toString());
    }

    private String toStr(Object val) {
        return val != null ? val.toString() : null;
    }

    private Integer toInt(Object val) {
        return val instanceof Number n ? n.intValue() : null;
    }

    private Double toDouble(Object val) {
        if (val instanceof BigDecimal bd) return bd.doubleValue();
        return val instanceof Number n ? n.doubleValue() : null;
    }

    private LocalDate toLocalDate(Object val) {
        if (val instanceof LocalDate ld) return ld;
        if (val instanceof Date d) return d.toLocalDate();
        return val != null ? LocalDate.parse(val.toString()) : null;
    }

    private Instant toInstant(Object val) {
        if (val instanceof Instant i) return i;
        if (val instanceof Timestamp ts) return ts.toInstant();
        return null;
    }

    private List<String> parseSkills(String json) {
        if (json == null || json.isBlank()) {
            return Collections.emptyList();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception ignored) {
            return Collections.emptyList();
        }
    }
}
