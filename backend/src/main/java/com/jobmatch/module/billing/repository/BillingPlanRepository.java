package com.jobmatch.module.billing.repository;

import com.jobmatch.module.billing.entity.BillingPlan;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface BillingPlanRepository extends JpaRepository<BillingPlan, String> {

    List<BillingPlan> findByTargetRoleAndIsActiveTrueOrderByDisplayOrderAsc(String targetRole);

    List<BillingPlan> findByIsActiveTrueOrderByDisplayOrderAsc();
}
