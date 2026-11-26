package com.jobmatch.module.billing.repository;

import com.jobmatch.module.billing.entity.AiModelPricing;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AiModelPricingRepository extends JpaRepository<AiModelPricing, String> {

    List<AiModelPricing> findAllByOrderByModelIdAsc();
}
