package com.jobmatch.module.admin;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.admin.controller.AdminController;
import com.jobmatch.module.admin.dto.AdminStatsResponse;
import com.jobmatch.module.admin.service.AdminService;
import com.jobmatch.module.auth.entity.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.math.BigDecimal;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AdminControllerTest {

    @Mock
    private AdminService adminService;

    @InjectMocks
    private AdminController adminController;

    private MockMvc mockMvc;
    private UserPrincipal adminPrincipal;
    private UUID adminUserId;

    @BeforeEach
    void setUp() {
        adminUserId = UUID.randomUUID();
        adminPrincipal = new UserPrincipal(adminUserId, "admin@jobmatch.vn", "password", UserRole.ADMIN, true);

        mockMvc = MockMvcBuilders.standaloneSetup(adminController)
                .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                    @Override
                    public boolean supportsParameter(MethodParameter parameter) {
                        return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
                    }

                    @Override
                    public Object resolveArgument(MethodParameter parameter,
                                                  ModelAndViewContainer mavContainer,
                                                  NativeWebRequest webRequest,
                                                  WebDataBinderFactory binderFactory) {
                        return adminPrincipal;
                    }
                })
                .build();
    }

    @Test
    @DisplayName("getStats returns dashboard metrics")
    void getStats_success() {
        AdminStatsResponse mockStats = AdminStatsResponse.builder()
                .totalUsers(150)
                .totalCandidates(120)
                .totalRecruiters(28)
                .totalAdmins(2)
                .totalJobs(45)
                .publishedJobs(38)
                .totalApplications(320)
                .averageMatchScore(BigDecimal.valueOf(84.2))
                .build();

        when(adminService.getDashboardStats()).thenReturn(mockStats);

        ResponseEntity<AdminStatsResponse> response = adminController.getStats(adminPrincipal);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getTotalUsers()).isEqualTo(150);
        assertThat(response.getBody().getTotalApplications()).isEqualTo(320);
        verify(adminService).getDashboardStats();
    }

    @Test
    @DisplayName("MockMvc: GET /api/v1/admin/stats returns 200 OK")
    void mockMvc_getStats() throws Exception {
        AdminStatsResponse mockStats = AdminStatsResponse.builder()
                .totalUsers(10)
                .totalJobs(5)
                .build();

        when(adminService.getDashboardStats()).thenReturn(mockStats);

        mockMvc.perform(get("/api/v1/admin/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(10))
                .andExpect(jsonPath("$.totalJobs").value(5));

        verify(adminService).getDashboardStats();
    }
}

