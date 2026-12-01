package com.jobmatch.module.auth.repository;

import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserRole;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    Optional<User> findByIdAndIsActiveTrue(UUID id);

    long countByRole(UserRole role);

    long countByRoleAndIsActiveTrue(UserRole role);

    long countByIsActiveTrue();

    Page<User> findByRole(UserRole role, Pageable pageable);

    Page<User> findByFullNameContainingIgnoreCaseOrEmailContainingIgnoreCase(String name, String email, Pageable pageable);

    Page<User> findByRoleAndFullNameContainingIgnoreCase(UserRole role, String name, Pageable pageable);

    @Query("""
            SELECT u FROM User u
            WHERE u.role = :role
              AND (LOWER(u.fullName) LIKE CONCAT('%', LOWER(:search), '%')
                   OR LOWER(u.email) LIKE CONCAT('%', LOWER(:search), '%'))
            """)
    Page<User> findByRoleAndSearch(@Param("role") UserRole role, @Param("search") String search, Pageable pageable);

    @Query("""
            SELECT u FROM User u
            WHERE (cast(:search as String) IS NULL
                   OR LOWER(u.fullName) LIKE CONCAT('%', LOWER(cast(:search as String)), '%')
                   OR LOWER(u.email) LIKE CONCAT('%', LOWER(cast(:search as String)), '%'))
            """)
    Page<User> findAdminUsersAllRoles(@Param("search") String search, Pageable pageable);

    @Query("""
            SELECT u FROM User u
            WHERE u.isActive = :active
              AND (cast(:search as String) IS NULL
                   OR LOWER(u.fullName) LIKE CONCAT('%', LOWER(cast(:search as String)), '%')
                   OR LOWER(u.email) LIKE CONCAT('%', LOWER(cast(:search as String)), '%'))
            """)
    Page<User> findAdminUsersAllRolesByActive(@Param("active") boolean active, @Param("search") String search, Pageable pageable);

    @Query("""
            SELECT u FROM User u
            WHERE u.role = :role
              AND (cast(:search as String) IS NULL
                   OR LOWER(u.fullName) LIKE CONCAT('%', LOWER(cast(:search as String)), '%')
                   OR LOWER(u.email) LIKE CONCAT('%', LOWER(cast(:search as String)), '%'))
            """)
    Page<User> findAdminUsersByRole(@Param("role") UserRole role, @Param("search") String search, Pageable pageable);

    @Query("""
            SELECT u FROM User u
            WHERE u.role = :role
              AND u.isActive = :active
              AND (cast(:search as String) IS NULL
                   OR LOWER(u.fullName) LIKE CONCAT('%', LOWER(cast(:search as String)), '%')
                   OR LOWER(u.email) LIKE CONCAT('%', LOWER(cast(:search as String)), '%'))
            """)
    Page<User> findAdminUsersByRoleAndActive(
            @Param("role") UserRole role,
            @Param("active") boolean active,
            @Param("search") String search,
            Pageable pageable
    );
}
