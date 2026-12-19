import type { ProjectOptions } from "../types/index.ts";
import type { FileMap } from "../utils/fs.ts";
import { runScript } from "./common.ts";

/*
 * Spring Boot 3 + Next.js stack: Java 21, Spring Security 6, JPA + Flyway, Postgres.
 *
 *   - BCrypt password hashing + JWT HS256 (JJWT 0.12.6) access/refresh rotation
 *   - Atomic conditional refresh-token revocation via JPQL @Modifying update
 *   - RBAC example: USER / ADMIN roles + @PreAuthorize("hasRole('ADMIN')") route
 *   - Flyway SQL migration, OpenAPI/Swagger UI (springdoc), Actuator readiness
 *   - MockMvc integration test suite on H2 in-memory DB, multi-stage Dockerfile
 */

const DEV_JWT_SECRET = "dev-only-change-me-replace-before-production-32b";

function artifactId(projectName: string): string {
  return projectName.toLowerCase().replace(/[^a-z0-9-]/g, "-");
}

export const SPRING_GITIGNORE_EXTRA = `# next.js
.next/
next-env.d.ts
*.tsbuildinfo

# java / maven
server/target/
*.class
`;

export function springRootPackageJson(o: ProjectOptions): string {
  const pm = o.packageManager;
  return (
    JSON.stringify(
      {
        name: o.projectName,
        version: "0.1.0",
        private: true,
        type: "module",
        scripts: {
          dev: `concurrently "cd server && mvn spring-boot:run" "cd client && ${runScript(pm, "dev")}"`,
          "dev:api": "cd server && mvn spring-boot:run",
          "dev:client": `cd client && ${runScript(pm, "dev")}`,
          "db:up": "docker compose up -d",
          "db:down": "docker compose down",
          test: "cd server && mvn test",
          build: `cd server && mvn -DskipTests package && cd ../client && ${runScript(pm, "build")}`,
        },
        devDependencies: { concurrently: "^9.1.2" },
      },
      null,
      2,
    ) + "\n"
  );
}

export function springFiles(o: ProjectOptions): FileMap {
  const artifact = artifactId(o.projectName);
  const pkg = "com/example/api";
  return {
    "server/pom.xml": `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.4.5</version>
    <relativePath/>
  </parent>
  <groupId>com.example</groupId>
  <artifactId>${artifact}</artifactId>
  <version>0.1.0</version>
  <properties>
    <java.version>21</java.version>
    <jjwt.version>0.12.6</jjwt.version>
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-web</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-security</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-data-jpa</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-validation</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-actuator</artifactId>
    </dependency>
    <dependency>
      <groupId>org.flywaydb</groupId>
      <artifactId>flyway-core</artifactId>
    </dependency>
    <dependency>
      <groupId>org.flywaydb</groupId>
      <artifactId>flyway-database-postgresql</artifactId>
    </dependency>
    <dependency>
      <groupId>org.postgresql</groupId>
      <artifactId>postgresql</artifactId>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>org.springdoc</groupId>
      <artifactId>springdoc-openapi-starter-webmvc-ui</artifactId>
      <version>2.8.5</version>
    </dependency>
    <dependency>
      <groupId>io.jsonwebtoken</groupId>
      <artifactId>jjwt-api</artifactId>
      <version>\${jjwt.version}</version>
    </dependency>
    <dependency>
      <groupId>io.jsonwebtoken</groupId>
      <artifactId>jjwt-impl</artifactId>
      <version>\${jjwt.version}</version>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>io.jsonwebtoken</groupId>
      <artifactId>jjwt-jackson</artifactId>
      <version>\${jjwt.version}</version>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
    <dependency>
      <groupId>org.springframework.security</groupId>
      <artifactId>spring-security-test</artifactId>
      <scope>test</scope>
    </dependency>
    <dependency>
      <groupId>com.h2database</groupId>
      <artifactId>h2</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
      </plugin>
    </plugins>
  </build>
</project>
`,
    "server/src/main/resources/application.yml": `server:
  port: \${PORT:5000}

spring:
  application:
    name: ${artifact}
  datasource:
    url: \${DATABASE_URL:jdbc:postgresql://localhost:5432/stackit}
    username: \${DATABASE_USER:postgres}
    password: \${DATABASE_PASSWORD:postgres}
  jpa:
    hibernate:
      ddl-auto: validate
    open-in-view: false
  flyway:
    enabled: true

management:
  endpoints:
    web:
      exposure:
        include: health,info

app:
  env: \${APP_ENV:development}
  client-url: \${CLIENT_URL:http://localhost:3000}
  jwt-secret: \${JWT_SECRET:${DEV_JWT_SECRET}}
  access-token-minutes: \${ACCESS_TOKEN_EXPIRE_MINUTES:15}
  refresh-token-days: \${REFRESH_TOKEN_EXPIRE_DAYS:7}
`,
    "server/src/test/resources/application-test.yml": `spring:
  datasource:
    url: jdbc:h2:mem:stackit;MODE=PostgreSQL;DB_CLOSE_DELAY=-1
    driver-class-name: org.h2.Driver
    username: sa
    password: ""
  jpa:
    hibernate:
      ddl-auto: create-drop
  flyway:
    enabled: false

app:
  env: test
  client-url: http://localhost:3000
  jwt-secret: test-secret-that-is-at-least-32-characters-long
  access-token-minutes: 15
  refresh-token-days: 7
`,
    "server/src/main/resources/db/migration/V1__initial_schema.sql": `CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(80) NOT NULL,
  hashed_password VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'USER',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  jti VARCHAR(64) NOT NULL UNIQUE,
  revoked BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_refresh_tokens_user_id ON refresh_tokens (user_id);
`,
    [`server/src/main/java/${pkg}/ApiApplication.java`]: `package com.example.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ApiApplication {
    public static void main(String[] args) {
        SpringApplication.run(ApiApplication.class, args);
    }
}
`,
    [`server/src/main/java/${pkg}/config/AppProperties.java`]: `package com.example.api.config;

import jakarta.annotation.PostConstruct;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.Set;

@Component
@ConfigurationProperties(prefix = "app")
public class AppProperties {
    private static final String DEV_SECRET = "${DEV_JWT_SECRET}";
    private static final Set<String> DEV_ENVS = Set.of("development", "dev", "test", "local");

    private String env = "development";
    private String clientUrl = "http://localhost:3000";
    private String jwtSecret = DEV_SECRET;
    private long accessTokenMinutes = 15;
    private long refreshTokenDays = 7;

    @PostConstruct
    void validate() {
        boolean isDev = DEV_ENVS.contains(env.toLowerCase());
        if (!isDev && (DEV_SECRET.equals(jwtSecret) || jwtSecret.length() < 32)) {
            throw new IllegalStateException("Set a strong JWT_SECRET (>= 32 chars) outside development");
        }
    }

    public String getEnv() { return env; }
    public void setEnv(String env) { this.env = env; }
    public String getClientUrl() { return clientUrl; }
    public void setClientUrl(String clientUrl) { this.clientUrl = clientUrl; }
    public String getJwtSecret() { return jwtSecret; }
    public void setJwtSecret(String jwtSecret) { this.jwtSecret = jwtSecret; }
    public long getAccessTokenMinutes() { return accessTokenMinutes; }
    public void setAccessTokenMinutes(long accessTokenMinutes) { this.accessTokenMinutes = accessTokenMinutes; }
    public long getRefreshTokenDays() { return refreshTokenDays; }
    public void setRefreshTokenDays(long refreshTokenDays) { this.refreshTokenDays = refreshTokenDays; }
}
`,
    [`server/src/main/java/${pkg}/domain/User.java`]: `package com.example.api.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "users")
public class User {
    @Id
    @Column(length = 36)
    private String id = UUID.randomUUID().toString();

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(name = "full_name", nullable = false, length = 80)
    private String fullName;

    @Column(name = "hashed_password", nullable = false, length = 255)
    private String hashedPassword;

    @Column(nullable = false, length = 20)
    private String role = "USER";

    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public User() {}

    public User(String email, String fullName, String hashedPassword, String role) {
        this.email = email;
        this.fullName = fullName;
        this.hashedPassword = hashedPassword;
        this.role = role;
    }

    public String getId() { return id; }
    public String getEmail() { return email; }
    public String getFullName() { return fullName; }
    public String getHashedPassword() { return hashedPassword; }
    public String getRole() { return role; }
    public boolean isActive() { return isActive; }
    public Instant getCreatedAt() { return createdAt; }
}
`,
    [`server/src/main/java/${pkg}/domain/RefreshToken.java`]: `package com.example.api.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "refresh_tokens")
public class RefreshToken {
    @Id
    @Column(length = 36)
    private String id = UUID.randomUUID().toString();

    @Column(name = "user_id", nullable = false, length = 36)
    private String userId;

    @Column(nullable = false, unique = true, length = 64)
    private String jti;

    @Column(nullable = false)
    private boolean revoked = false;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public RefreshToken() {}

    public RefreshToken(String userId, String jti, Instant expiresAt) {
        this.userId = userId;
        this.jti = jti;
        this.expiresAt = expiresAt;
    }

    public String getId() { return id; }
    public String getUserId() { return userId; }
    public String getJti() { return jti; }
    public boolean isRevoked() { return revoked; }
    public Instant getExpiresAt() { return expiresAt; }
}
`,
    [`server/src/main/java/${pkg}/repository/UserRepository.java`]: `package com.example.api.repository;

import com.example.api.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, String> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
}
`,
    [`server/src/main/java/${pkg}/repository/RefreshTokenRepository.java`]: `package com.example.api.repository;

import com.example.api.domain.RefreshToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, String> {
    Optional<RefreshToken> findByJti(String jti);

    @Modifying
    @Query("UPDATE RefreshToken t SET t.revoked = true WHERE t.jti = :jti AND t.revoked = false")
    int revokeIfActive(@Param("jti") String jti);
}
`,
    [`server/src/main/java/${pkg}/common/ApiException.java`]: `package com.example.api.common;

import org.springframework.http.HttpStatus;

public class ApiException extends RuntimeException {
    private final HttpStatus status;

    public ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public HttpStatus getStatus() { return status; }
}
`,
    [`server/src/main/java/${pkg}/common/GlobalExceptionHandler.java`]: `package com.example.api.common;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;
import java.util.stream.Collectors;

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Map<String, String>> handleApi(ApiException ex) {
        return ResponseEntity.status(ex.getStatus()).body(Map.of("detail", ex.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> handleValidation(MethodArgumentNotValidException ex) {
        String detail = ex.getBindingResult().getFieldErrors().stream()
                .map(err -> err.getField() + ": " + err.getDefaultMessage())
                .collect(Collectors.joining(", "));
        return ResponseEntity.badRequest().body(Map.of("detail", detail.isEmpty() ? "Invalid request" : detail));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> handleDenied(AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("detail", "Forbidden"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, String>> handleUnexpected(Exception ex) {
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("detail", "Internal server error"));
    }
}
`,
    [`server/src/main/java/${pkg}/security/JwtService.java`]: `package com.example.api.security;

import com.example.api.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {
    private final SecretKey key;

    public JwtService(AppProperties props) {
        this.key = Keys.hmacShaKeyFor(props.getJwtSecret().getBytes(StandardCharsets.UTF_8));
    }

    public record SignedToken(String token, String jti) {}

    public SignedToken sign(String subject, String type, String role, Duration ttl) {
        String jti = UUID.randomUUID().toString();
        Instant now = Instant.now();
        String token = Jwts.builder()
                .subject(subject)
                .id(jti)
                .claim("type", type)
                .claim("role", role)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(ttl)))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
        return new SignedToken(token, jti);
    }

    public Claims verify(String token, String expectedType) {
        Claims claims = Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
        if (!expectedType.equals(claims.get("type", String.class))) {
            throw new IllegalArgumentException("Unexpected token type");
        }
        return claims;
    }
}
`,
    [`server/src/main/java/${pkg}/security/JwtAuthFilter.java`]: `package com.example.api.security;

import com.example.api.repository.UserRepository;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {
    private final JwtService jwtService;
    private final UserRepository users;

    public JwtAuthFilter(JwtService jwtService, UserRepository users) {
        this.jwtService = jwtService;
        this.users = users;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String header = req.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith("Bearer ")) {
            try {
                Claims claims = jwtService.verify(header.substring(7), "access");
                users.findById(claims.getSubject()).filter(u -> u.isActive()).ifPresent(user -> {
                    var auth = new UsernamePasswordAuthenticationToken(
                            user,
                            null,
                            List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole()))
                    );
                    SecurityContextHolder.getContext().setAuthentication(auth);
                });
            } catch (Exception ignored) {
                // Invalid token leaves SecurityContext empty -> 401 on protected routes.
            }
        }
        chain.doFilter(req, res);
    }
}
`,
    [`server/src/main/java/${pkg}/security/SecurityConfig.java`]: `package com.example.api.security;

import com.example.api.config.AppProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, JwtAuthFilter jwtFilter, AppProperties props) throws Exception {
        return http
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(corsSource(props)))
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex.authenticationEntryPoint((req, res, e) -> {
                    res.setStatus(HttpStatus.UNAUTHORIZED.value());
                    res.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    res.getWriter().write("{\\"detail\\":\\"Not authenticated\\"}");
                }))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(
                                "/",
                                "/api/health",
                                "/api/health/ready",
                                "/api/auth/signup",
                                "/api/auth/login",
                                "/api/auth/refresh",
                                "/api/auth/logout",
                                "/swagger-ui/**",
                                "/swagger-ui.html",
                                "/v3/api-docs/**",
                                "/actuator/health"
                        ).permitAll()
                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    private CorsConfigurationSource corsSource(AppProperties props) {
        CorsConfiguration cfg = new CorsConfiguration();
        cfg.setAllowedOrigins(List.of(props.getClientUrl()));
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cfg.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept"));
        cfg.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cfg);
        return source;
    }
}
`,
    [`server/src/main/java/${pkg}/dto/AuthDtos.java`]: `package com.example.api.dto;

import com.example.api.domain.User;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class AuthDtos {
    private AuthDtos() {}

    public record SignupRequest(
            @NotBlank @Email String email,
            @NotBlank @Size(min = 1, max = 80) String full_name,
            @NotBlank @Size(min = 8, max = 128) String password
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank @Size(min = 1, max = 128) String password
    ) {}

    public record RefreshRequest(@NotBlank String refresh_token) {}

    public record TokenPair(String access_token, String refresh_token, String token_type, long expires_in) {}

    public record UserResponse(String id, String email, String full_name, String role, boolean is_active, Instant created_at) {
        public static UserResponse from(User u) {
            return new UserResponse(u.getId(), u.getEmail(), u.getFullName(), u.getRole(), u.isActive(), u.getCreatedAt());
        }
    }
}
`,
    [`server/src/main/java/${pkg}/service/AuthService.java`]: `package com.example.api.service;

import com.example.api.common.ApiException;
import com.example.api.config.AppProperties;
import com.example.api.domain.RefreshToken;
import com.example.api.domain.User;
import com.example.api.dto.AuthDtos.*;
import com.example.api.repository.RefreshTokenRepository;
import com.example.api.repository.UserRepository;
import com.example.api.security.JwtService;
import io.jsonwebtoken.Claims;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;

@Service
public class AuthService {
    private final UserRepository users;
    private final RefreshTokenRepository tokens;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final AppProperties props;

    public AuthService(UserRepository users, RefreshTokenRepository tokens, PasswordEncoder encoder, JwtService jwt, AppProperties props) {
        this.users = users;
        this.tokens = tokens;
        this.encoder = encoder;
        this.jwt = jwt;
        this.props = props;
    }

    @Transactional
    public UserResponse signup(SignupRequest req) {
        String email = req.email().trim().toLowerCase();
        if (users.existsByEmail(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "Email already registered");
        }
        User user = users.save(new User(email, req.full_name().trim(), encoder.encode(req.password()), "USER"));
        return UserResponse.from(user);
    }

    @Transactional
    public TokenPair login(LoginRequest req) {
        User user = users.findByEmail(req.email().trim().toLowerCase())
                .filter(u -> encoder.matches(req.password(), u.getHashedPassword()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Incorrect email or password"));
        if (!user.isActive()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Inactive user");
        }
        return issueTokens(user);
    }

    @Transactional
    public TokenPair rotate(String rawRefreshToken) {
        Claims claims;
        try {
            claims = jwt.verify(rawRefreshToken, "refresh");
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid or expired token");
        }
        RefreshToken stored = tokens.findByJti(claims.getId())
                .filter(t -> !t.isRevoked())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Refresh token has been revoked"));
        if (!stored.getExpiresAt().isAfter(Instant.now())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Refresh token has expired");
        }
        User user = users.findById(claims.getSubject())
                .filter(User::isActive)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found or inactive"));
        if (tokens.revokeIfActive(claims.getId()) != 1) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Refresh token has been revoked");
        }
        return issueTokens(user);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        try {
            Claims claims = jwt.verify(rawRefreshToken, "refresh");
            tokens.revokeIfActive(claims.getId());
        } catch (Exception ignored) {
            // Logout is idempotent.
        }
    }

    private TokenPair issueTokens(User user) {
        Duration accessTtl = Duration.ofMinutes(props.getAccessTokenMinutes());
        Duration refreshTtl = Duration.ofDays(props.getRefreshTokenDays());
        var access = jwt.sign(user.getId(), "access", user.getRole(), accessTtl);
        var refresh = jwt.sign(user.getId(), "refresh", user.getRole(), refreshTtl);
        tokens.save(new RefreshToken(user.getId(), refresh.jti(), Instant.now().plus(refreshTtl)));
        return new TokenPair(access.token(), refresh.token(), "bearer", accessTtl.toSeconds());
    }
}
`,
    [`server/src/main/java/${pkg}/web/HealthController.java`]: `package com.example.api.web;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.sql.Connection;
import java.time.Instant;
import java.util.Map;

@RestController
public class HealthController {
    private static final Instant STARTED_AT = Instant.now();
    private final DataSource dataSource;

    public HealthController(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    @GetMapping("/api/health")
    public Map<String, Object> health() {
        double uptime = (Instant.now().toEpochMilli() - STARTED_AT.toEpochMilli()) / 1000.0;
        return Map.of("status", "ok", "uptime", uptime);
    }

    @GetMapping("/api/health/ready")
    public ResponseEntity<Map<String, String>> ready() {
        try (Connection conn = dataSource.getConnection()) {
            if (conn.isValid(2)) {
                return ResponseEntity.ok(Map.of("status", "ready", "database", "ok"));
            }
        } catch (Exception ignored) {}
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Map.of("detail", "database unavailable"));
    }
}
`,
    [`server/src/main/java/${pkg}/web/AuthController.java`]: `package com.example.api.web;

import com.example.api.domain.User;
import com.example.api.dto.AuthDtos.*;
import com.example.api.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping("/signup")
    public ResponseEntity<UserResponse> signup(@Valid @RequestBody SignupRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(auth.signup(req));
    }

    @PostMapping("/login")
    public TokenPair login(@Valid @RequestBody LoginRequest req) {
        return auth.login(req);
    }

    @PostMapping("/refresh")
    public TokenPair refresh(@Valid @RequestBody RefreshRequest req) {
        return auth.rotate(req.refresh_token());
    }

    @PostMapping("/logout")
    public Map<String, String> logout(@Valid @RequestBody RefreshRequest req) {
        auth.logout(req.refresh_token());
        return Map.of("message", "Logged out");
    }

    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal User user) {
        return UserResponse.from(user);
    }
}
`,
    [`server/src/main/java/${pkg}/web/UsersController.java`]: `package com.example.api.web;

import com.example.api.dto.AuthDtos.UserResponse;
import com.example.api.repository.UserRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class UsersController {
    private final UserRepository users;

    public UsersController(UserRepository users) {
        this.users = users;
    }

    @GetMapping("/users")
    public List<UserResponse> list() {
        return users.findAll().stream().map(UserResponse::from).toList();
    }

    /** Example RBAC endpoint — requires role ADMIN. */
    @GetMapping("/admin/users")
    @PreAuthorize("hasRole('ADMIN')")
    public List<UserResponse> adminList() {
        return users.findAll().stream().map(UserResponse::from).toList();
    }
}
`,
    [`server/src/test/java/${pkg}/AuthFlowTest.java`]: `package com.example.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthFlowTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;

    @Test
    void fullAuthAndRbacFlow() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ok"));
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());

        String signup = """
                {"email":"ada@example.com","full_name":"Ada Lovelace","password":"correct-horse-battery"}
                """;
        mvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(signup))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("USER"));
        mvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(signup))
                .andExpect(status().isConflict());

        String loginRes = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\\"email\\":\\"ada@example.com\\",\\"password\\":\\"correct-horse-battery\\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode tokens = mapper.readTree(loginRes);
        String access = tokens.get("access_token").asText();
        String refresh = tokens.get("refresh_token").asText();

        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + access))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.full_name").value("Ada Lovelace"));

        // Standard USER cannot access ADMIN endpoint (RBAC).
        mvc.perform(get("/api/admin/users").header("Authorization", "Bearer " + access))
                .andExpect(status().isForbidden());

        String rotatedRes = mvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                .content("{\\"refresh_token\\":\\"" + refresh + "\\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String newRefresh = mapper.readTree(rotatedRes).get("refresh_token").asText();

        // Replay rejected.
        mvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                .content("{\\"refresh_token\\":\\"" + refresh + "\\"}"))
                .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/auth/logout").contentType(MediaType.APPLICATION_JSON)
                .content("{\\"refresh_token\\":\\"" + newRefresh + "\\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                .content("{\\"refresh_token\\":\\"" + newRefresh + "\\"}"))
                .andExpect(status().isUnauthorized());
    }
}
`,
    "server/Dockerfile": `FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app
RUN apk add --no-cache maven
COPY pom.xml .
COPY src ./src
RUN mvn -DskipTests package

FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S app && adduser -S app -G app
USER app
COPY --from=build /app/target/${artifact}-0.1.0.jar /app/app.jar
EXPOSE 5000
CMD ["java", "-jar", "/app/app.jar"]
`,
    "server/.env.example": `# Copy to server/.env or export in your shell
APP_ENV=development
PORT=5000
CLIENT_URL=http://localhost:3000
DATABASE_URL=jdbc:postgresql://localhost:5432/stackit
DATABASE_USER=postgres
DATABASE_PASSWORD=postgres
# Generate: openssl rand -base64 48
JWT_SECRET=${DEV_JWT_SECRET}
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7
`,
    "docker-compose.yml": `services:
  postgres:
    image: postgres:16
    restart: unless-stopped
    ports: ["127.0.0.1:5432:5432"]
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: stackit
    volumes: ["pg-data:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d stackit"]
      interval: 5s
      timeout: 3s
      retries: 10
volumes:
  pg-data:
`,
  };
}

export function springReadme(o: ProjectOptions): string {
  const pm = o.packageManager;
  return `# ${o.projectName}

Scaffolded with **stackit** — \`spring-boot\` (Java 21 + Spring Boot 3.4 + Spring Security + Flyway + Next.js).

Ships real auth (BCrypt, JWT access/refresh with atomic rotation), **RBAC** (\`USER\` / \`ADMIN\`
via \`@PreAuthorize\`), Flyway migrations, Swagger UI (\`/swagger-ui.html\`), Actuator health,
MockMvc tests on H2, and a multi-stage \`Dockerfile\`.

## Quickstart

\`\`\`bash
cd ${o.projectName}
docker compose up -d          # Postgres on 127.0.0.1:5432
${runScript(pm, "dev")}       # Spring Boot :5000 + Next.js :3000
\`\`\`

- Client: http://localhost:3000
- API: http://localhost:5000/api/health
- Swagger UI: http://localhost:5000/swagger-ui.html
`;
}
