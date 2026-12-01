package com.jobmatch.module.admin;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.admin.controller.AdminController;
import com.jobmatch.module.admin.dto.AdminCompanyResponse;
import com.jobmatch.module.admin.dto.AdminJobDetailResponse;
import com.jobmatch.module.admin.dto.AdminStatsResponse;
import com.jobmatch.module.admin.dto.AdminUserResponse;
import com.jobmatch.module.admin.dto.UpdateUserStatusRequest;
import com.jobmatch.module.admin.service.AdminService;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.recruitment.entity.JobStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
                .setCustomArgumentResolvers(
                        new PageableHandlerMethodArgumentResolver(),
                        new HandlerMethodArgumentResolver() {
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
                        }
                )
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

    @Test
    @DisplayName("MockMvc: PUT /api/v1/admin/users/{id}/status passes actor admin id")
    void mockMvc_toggleUserStatus() throws Exception {
        UUID targetId = UUID.randomUUID();
        AdminUserResponse resp = AdminUserResponse.builder()
                .id(targetId)
                .email("user@jobmatch.vn")
                .fullName("Test User")
                .role(UserRole.CANDIDATE)
                .isActive(false)
                .build();

        when(adminService.toggleUserStatus(adminUserId, targetId, false)).thenReturn(resp);

        mockMvc.perform(put("/api/v1/admin/users/" + targetId + "/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        verify(adminService).toggleUserStatus(adminUserId, targetId, false);
    }

    @Test
    @DisplayName("MockMvc: GET /api/v1/admin/jobs/{id} returns job details")
    void mockMvc_getJobDetail() throws Exception {
        UUID jobId = UUID.randomUUID();
        AdminJobDetailResponse detail = AdminJobDetailResponse.builder()
                .id(jobId)
                .title("Senior Backend Engineer")
                .companyName("Acme Corp")
                .status(JobStatus.PUBLISHED)
                .isActive(true)
                .build();

        when(adminService.getJobDetail(jobId)).thenReturn(detail);

        mockMvc.perform(get("/api/v1/admin/jobs/" + jobId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Senior Backend Engineer"))
                .andExpect(jsonPath("$.companyName").value("Acme Corp"));

        verify(adminService).getJobDetail(jobId);
    }

    @Test
    @DisplayName("MockMvc: GET /api/v1/admin/companies forwards search filter")
    void mockMvc_listCompaniesWithSearch() throws Exception {
        Page<AdminCompanyResponse> page = new PageImpl<>(
                List.of(
                        AdminCompanyResponse.builder()
                                .id(UUID.randomUUID())
                                .name("TechNova")
                                .totalJobs(3)
                                .activeJobs(2)
                                .recruiterCount(1)
                                .build()
                ),
                PageRequest.of(0, 20),
                1
        );

        when(adminService.listCompanies(eq("Tech"), any(Pageable.class))).thenReturn(page);

        mockMvc.perform(get("/api/v1/admin/companies").param("search", "Tech"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].name").value("TechNova"))
                .andExpect(jsonPath("$.content[0].recruiterCount").value(1));

        verify(adminService).listCompanies(eq("Tech"), any(Pageable.class));
    }
}

