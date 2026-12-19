import type { ProjectOptions } from "../types/index.ts";
import type { FileMap } from "../utils/fs.ts";
import { runScript } from "./common.ts";

/*
 * ASP.NET Core 9 Minimal APIs + Next.js stack: EF Core + Postgres, Scalar OpenAPI, xUnit.
 *
 *   - PasswordHasher<User> + JWT HS256 access/refresh with atomic ExecuteUpdateAsync revocation
 *   - Built-in OpenAPI + Scalar interactive UI at /scalar/v1
 *   - Prod secret enforcement, CORS, security headers, unified { detail } errors
 *   - xUnit WebApplicationFactory integration tests (in-memory SQLite), multi-stage Dockerfile
 */

const DEV_JWT_SECRET = "dev-only-change-me-replace-before-production-32b";

export const DOTNET_GITIGNORE_EXTRA = `# next.js
.next/
next-env.d.ts
*.tsbuildinfo

# .NET
server/**/bin/
server/**/obj/
`;

export function dotnetRootPackageJson(o: ProjectOptions): string {
  const pm = o.packageManager;
  return (
    JSON.stringify(
      {
        name: o.projectName,
        version: "0.1.0",
        private: true,
        type: "module",
        scripts: {
          dev: `concurrently "cd server/Api && dotnet run --urls http://localhost:5000" "cd client && ${runScript(pm, "dev")}"`,
          "dev:api": "cd server/Api && dotnet run --urls http://localhost:5000",
          "dev:client": `cd client && ${runScript(pm, "dev")}`,
          "db:up": "docker compose up -d",
          "db:down": "docker compose down",
          test: "cd server && dotnet test",
          build: `cd server && dotnet build -c Release && cd ../client && ${runScript(pm, "build")}`,
        },
        devDependencies: { concurrently: "^9.1.2" },
      },
      null,
      2,
    ) + "\n"
  );
}

export function dotnetFiles(o: ProjectOptions): FileMap {
  return {
    "server/Api/Api.csproj": `<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net9.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.AspNetCore.Authentication.JwtBearer" Version="9.0.3" />
    <PackageReference Include="Microsoft.AspNetCore.OpenApi" Version="9.0.3" />
    <PackageReference Include="Microsoft.EntityFrameworkCore" Version="9.0.3" />
    <PackageReference Include="Microsoft.EntityFrameworkCore.Sqlite" Version="9.0.3" />
    <PackageReference Include="Npgsql.EntityFrameworkCore.PostgreSQL" Version="9.0.4" />
    <PackageReference Include="Scalar.AspNetCore" Version="2.1.6" />
  </ItemGroup>
</Project>
`,
    "server/Api.Tests/Api.Tests.csproj": `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net9.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <IsPackable>false</IsPackable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="9.0.3" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="17.13.0" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.0.2" />
  </ItemGroup>
  <ItemGroup>
    <ProjectReference Include="..\\Api\\Api.csproj" />
  </ItemGroup>
</Project>
`,
    "server/Api/appsettings.json": `{
  "Logging": {
    "LogLevel": {
      "Default": "Information",
      "Microsoft.AspNetCore": "Warning"
    }
  },
  "AllowedHosts": "*",
  "App": {
    "ClientUrl": "http://localhost:3000",
    "JwtSecret": "${DEV_JWT_SECRET}",
    "AccessTokenMinutes": 15,
    "RefreshTokenDays": 7,
    "AutoCreateTables": true
  },
  "ConnectionStrings": {
    "Default": "Host=localhost;Port=5432;Database=stackit;Username=postgres;Password=postgres"
  }
}
`,
    "server/Api/Data/Entities.cs": `using System.ComponentModel.DataAnnotations;

namespace Api.Data;

public class User
{
    [Key, MaxLength(36)]
    public string Id { get; set; } = Guid.NewGuid().ToString();

    [Required, MaxLength(255)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(80)]
    public string FullName { get; set; } = string.Empty;

    [Required, MaxLength(255)]
    public string HashedPassword { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public class RefreshToken
{
    [Key, MaxLength(36)]
    public string Id { get; set; } = Guid.NewGuid().ToString();

    [Required, MaxLength(36)]
    public string UserId { get; set; } = string.Empty;
    public User? User { get; set; }

    [Required, MaxLength(64)]
    public string Jti { get; set; } = string.Empty;

    public bool Revoked { get; set; }
    public DateTimeOffset ExpiresAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
`,
    "server/Api/Data/AppDbContext.cs": `using Microsoft.EntityFrameworkCore;

namespace Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>()
            .HasIndex(u => u.Email)
            .IsUnique();

        modelBuilder.Entity<RefreshToken>()
            .HasIndex(t => t.Jti)
            .IsUnique();

        modelBuilder.Entity<RefreshToken>()
            .HasOne(t => t.User)
            .WithMany()
            .HasForeignKey(t => t.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
`,
    "server/Api/Security/JwtService.cs": `using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace Api.Security;

public record TokenResult(string Token, string Jti);

public class JwtService(IConfiguration config)
{
    private readonly SymmetricSecurityKey _key =
        new(Encoding.UTF8.GetBytes(config["App:JwtSecret"] ?? throw new InvalidOperationException("Missing App:JwtSecret")));

    public TokenResult Sign(string subject, string type, TimeSpan ttl)
    {
        var jti = Guid.NewGuid().ToString();
        var creds = new SigningCredentials(_key, SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            claims:
            [
                new Claim(JwtRegisteredClaimNames.Sub, subject),
                new Claim(JwtRegisteredClaimNames.Jti, jti),
                new Claim("type", type),
            ],
            expires: DateTime.UtcNow.Add(ttl),
            signingCredentials: creds
        );
        return new TokenResult(new JwtSecurityTokenHandler().WriteToken(token), jti);
    }

    public ClaimsPrincipal? Verify(string raw, string expectedType)
    {
        try
        {
            var handler = new JwtSecurityTokenHandler { MapInboundClaims = false };
            var principal = handler.ValidateToken(raw, new TokenValidationParameters
            {
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = _key,
                ValidateIssuer = false,
                ValidateAudience = false,
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromSeconds(10),
            }, out _);
            return principal.FindFirst("type")?.Value == expectedType ? principal : null;
        }
        catch
        {
            return null;
        }
    }
}
`,
    "server/Api/Models/Dtos.cs": `using System.ComponentModel.DataAnnotations;
using Api.Data;

namespace Api.Models;

public record SignupRequest(
    [Required, EmailAddress] string email,
    [Required, MinLength(1), MaxLength(80)] string full_name,
    [Required, MinLength(8), MaxLength(128)] string password
);

public record LoginRequest(
    [Required, EmailAddress] string email,
    [Required, MinLength(1), MaxLength(128)] string password
);

public record RefreshRequest([Required] string refresh_token);

public record TokenPair(string access_token, string refresh_token, string token_type, int expires_in);

public record UserResponse(string id, string email, string full_name, bool is_active, DateTimeOffset created_at)
{
    public static UserResponse From(User u) => new(u.Id, u.Email, u.FullName, u.IsActive, u.CreatedAt);
}
`,
    "server/Api/Program.cs": `using System.IdentityModel.Tokens.Jwt;
using System.Text;
using Api.Data;
using Api.Models;
using Api.Security;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);
const string DevSecret = "${DEV_JWT_SECRET}";
var jwtSecret = builder.Configuration["App:JwtSecret"] ?? DevSecret;

if (builder.Environment.IsProduction() && (jwtSecret == DevSecret || jwtSecret.Length < 32))
    throw new InvalidOperationException("Set a strong App__JwtSecret (>= 32 chars) in production.");

var useSqlite = builder.Configuration["App:UseSqlite"] == "true";
var connectionString = builder.Configuration.GetConnectionString("Default")
    ?? "Host=localhost;Port=5432;Database=stackit;Username=postgres;Password=postgres";

builder.Services.AddDbContext<AppDbContext>(opt =>
{
    if (useSqlite) opt.UseSqlite(connectionString);
    else opt.UseNpgsql(connectionString);
});

builder.Services.AddSingleton<JwtService>();
builder.Services.AddSingleton<PasswordHasher<User>>();
builder.Services.AddOpenApi();

var clientUrl = builder.Configuration["App:ClientUrl"] ?? "http://localhost:3000";
builder.Services.AddCors(opt => opt.AddDefaultPolicy(p =>
    p.WithOrigins(clientUrl).AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(opt =>
    {
        opt.MapInboundClaims = false;
        opt.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)),
            ValidateIssuer = false,
            ValidateAudience = false,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(10),
        };
    });
builder.Services.AddAuthorization();

var app = builder.Build();
var startedAt = DateTimeOffset.UtcNow;

if (builder.Configuration.GetValue("App:AutoCreateTables", true))
{
    using var scope = app.Services.CreateScope();
    scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.EnsureCreated();
}

app.Use(async (ctx, next) =>
{
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["X-Frame-Options"] = "DENY";
    ctx.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    await next();
});

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapGet("/api/health", () => Results.Ok(new
{
    status = "ok",
    uptime = Math.Round((DateTimeOffset.UtcNow - startedAt).TotalSeconds, 3),
}));

app.MapGet("/api/health/ready", async (AppDbContext db) =>
    await db.Database.CanConnectAsync()
        ? Results.Ok(new { status = "ready", database = "ok" })
        : Results.Json(new { detail = "database unavailable" }, statusCode: 503));

app.MapPost("/api/auth/signup", async (SignupRequest req, AppDbContext db, PasswordHasher<User> hasher) =>
{
    var email = req.email.Trim().ToLowerInvariant();
    if (string.IsNullOrWhiteSpace(email) || !email.Contains('@') ||
        string.IsNullOrWhiteSpace(req.full_name) || req.password.Length < 8)
        return Results.BadRequest(new { detail = "Valid email, full_name, and password (>= 8 chars) required" });

    if (await db.Users.AnyAsync(u => u.Email == email))
        return Results.Conflict(new { detail = "Email already registered" });

    var user = new User { Email = email, FullName = req.full_name.Trim() };
    user.HashedPassword = hasher.HashPassword(user, req.password);
    db.Users.Add(user);
    await db.SaveChangesAsync();
    return Results.Created($"/api/users/{user.Id}", UserResponse.From(user));
});

app.MapPost("/api/auth/login", async (LoginRequest req, AppDbContext db, PasswordHasher<User> hasher, JwtService jwt, IConfiguration cfg) =>
{
    var email = req.email.Trim().ToLowerInvariant();
    var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email);
    if (user is null || hasher.VerifyHashedPassword(user, user.HashedPassword, req.password) == PasswordVerificationResult.Failed)
        return Results.Json(new { detail = "Incorrect email or password" }, statusCode: 401);
    if (!user.IsActive)
        return Results.Json(new { detail = "Inactive user" }, statusCode: 403);

    var accessTtl = TimeSpan.FromMinutes(cfg.GetValue("App:AccessTokenMinutes", 15));
    var refreshTtl = TimeSpan.FromDays(cfg.GetValue("App:RefreshTokenDays", 7));
    var access = jwt.Sign(user.Id, "access", accessTtl);
    var refresh = jwt.Sign(user.Id, "refresh", refreshTtl);

    db.RefreshTokens.Add(new RefreshToken
    {
        UserId = user.Id,
        Jti = refresh.Jti,
        ExpiresAt = DateTimeOffset.UtcNow.Add(refreshTtl),
    });
    await db.SaveChangesAsync();

    return Results.Ok(new TokenPair(access.Token, refresh.Token, "bearer", (int)accessTtl.TotalSeconds));
});

app.MapPost("/api/auth/refresh", async (RefreshRequest req, AppDbContext db, JwtService jwt, IConfiguration cfg) =>
{
    var principal = jwt.Verify(req.refresh_token, "refresh");
    if (principal is null)
        return Results.Json(new { detail = "Invalid or expired token" }, statusCode: 401);

    var jti = principal.FindFirst(JwtRegisteredClaimNames.Jti)?.Value;
    var sub = principal.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
    if (string.IsNullOrEmpty(jti) || string.IsNullOrEmpty(sub))
        return Results.Json(new { detail = "Invalid token claims" }, statusCode: 401);

    var stored = await db.RefreshTokens.FirstOrDefaultAsync(t => t.Jti == jti);
    if (stored is null || stored.Revoked)
        return Results.Json(new { detail = "Refresh token has been revoked" }, statusCode: 401);
    if (stored.ExpiresAt <= DateTimeOffset.UtcNow)
        return Results.Json(new { detail = "Refresh token has expired" }, statusCode: 401);

    var user = await db.Users.FindAsync(sub);
    if (user is null || !user.IsActive)
        return Results.Json(new { detail = "User not found or inactive" }, statusCode: 401);

    // Atomic conditional update prevents concurrent refresh-token replay.
    var affected = await db.RefreshTokens
        .Where(t => t.Id == stored.Id && !t.Revoked)
        .ExecuteUpdateAsync(s => s.SetProperty(t => t.Revoked, true));
    if (affected != 1)
        return Results.Json(new { detail = "Refresh token has been revoked" }, statusCode: 401);

    var accessTtl = TimeSpan.FromMinutes(cfg.GetValue("App:AccessTokenMinutes", 15));
    var refreshTtl = TimeSpan.FromDays(cfg.GetValue("App:RefreshTokenDays", 7));
    var access = jwt.Sign(user.Id, "access", accessTtl);
    var refresh = jwt.Sign(user.Id, "refresh", refreshTtl);

    db.RefreshTokens.Add(new RefreshToken
    {
        UserId = user.Id,
        Jti = refresh.Jti,
        ExpiresAt = DateTimeOffset.UtcNow.Add(refreshTtl),
    });
    await db.SaveChangesAsync();

    return Results.Ok(new TokenPair(access.Token, refresh.Token, "bearer", (int)accessTtl.TotalSeconds));
});

app.MapPost("/api/auth/logout", async (RefreshRequest req, AppDbContext db, JwtService jwt) =>
{
    var principal = jwt.Verify(req.refresh_token, "refresh");
    var jti = principal?.FindFirst(JwtRegisteredClaimNames.Jti)?.Value;
    if (!string.IsNullOrEmpty(jti))
    {
        await db.RefreshTokens
            .Where(t => t.Jti == jti && !t.Revoked)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.Revoked, true));
    }
    return Results.Ok(new { message = "Logged out" });
});

app.MapGet("/api/auth/me", async (System.Security.Claims.ClaimsPrincipal principal, AppDbContext db) =>
{
    if (principal.FindFirst("type")?.Value != "access")
        return Results.Json(new { detail = "Expected an access token" }, statusCode: 401);
    var sub = principal.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
    var user = sub is null ? null : await db.Users.FindAsync(sub);
    return user is null || !user.IsActive
        ? Results.Json(new { detail = "User not found or inactive" }, statusCode: 401)
        : Results.Ok(UserResponse.From(user));
}).RequireAuthorization();

app.MapGet("/api/users", async (System.Security.Claims.ClaimsPrincipal principal, AppDbContext db) =>
{
    if (principal.FindFirst("type")?.Value != "access")
        return Results.Json(new { detail = "Expected an access token" }, statusCode: 401);
    var users = await db.Users.OrderByDescending(u => u.CreatedAt).ToListAsync();
    return Results.Ok(users.Select(UserResponse.From));
}).RequireAuthorization();

app.Run();

public partial class Program {}
`,
    "server/Api.Tests/AuthFlowTests.cs": `using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace Api.Tests;

public class AuthFlowTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public AuthFlowTests(WebApplicationFactory<Program> factory)
    {
        var dbPath = Path.Combine(Path.GetTempPath(), $"stackit-dotnet-{Guid.NewGuid()}.db");
        _client = factory.WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Testing");
            b.ConfigureAppConfiguration((_, cfg) => cfg.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["App:UseSqlite"] = "true",
                ["ConnectionStrings:Default"] = $"Data Source={dbPath}",
                ["App:JwtSecret"] = "test-secret-that-is-at-least-32-characters-long",
                ["App:AutoCreateTables"] = "true",
            }));
        }).CreateClient();
    }

    [Fact]
    public async Task Full_Auth_Rotation_Flow()
    {
        var health = await _client.GetAsync("/api/health");
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _client.GetAsync("/api/users")).StatusCode);

        var signup = new { email = "ada@example.com", full_name = "Ada Lovelace", password = "correct-horse-battery" };
        Assert.Equal(HttpStatusCode.Created, (await _client.PostAsJsonAsync("/api/auth/signup", signup)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await _client.PostAsJsonAsync("/api/auth/signup", signup)).StatusCode);

        var login = await _client.PostAsJsonAsync("/api/auth/login", new { signup.email, signup.password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        using var tokens = JsonDocument.Parse(await login.Content.ReadAsStringAsync());
        var access = tokens.RootElement.GetProperty("access_token").GetString()!;
        var refresh = tokens.RootElement.GetProperty("refresh_token").GetString()!;

        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", access);
        Assert.Equal(HttpStatusCode.OK, (await _client.GetAsync("/api/auth/me")).StatusCode);

        var rotated = await _client.PostAsJsonAsync("/api/auth/refresh", new { refresh_token = refresh });
        Assert.Equal(HttpStatusCode.OK, rotated.StatusCode);
        using var newTokens = JsonDocument.Parse(await rotated.Content.ReadAsStringAsync());
        var newRefresh = newTokens.RootElement.GetProperty("refresh_token").GetString()!;

        Assert.Equal(HttpStatusCode.Unauthorized, (await _client.PostAsJsonAsync("/api/auth/refresh", new { refresh_token = refresh })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _client.PostAsJsonAsync("/api/auth/logout", new { refresh_token = newRefresh })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _client.PostAsJsonAsync("/api/auth/refresh", new { refresh_token = newRefresh })).StatusCode);
    }
}
`,
    "server/Dockerfile": `FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src
COPY Api/Api.csproj Api/
RUN dotnet restore Api/Api.csproj
COPY Api/ Api/
RUN dotnet publish Api/Api.csproj -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:9.0
WORKDIR /app
USER app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:5000
EXPOSE 5000
ENTRYPOINT ["dotnet", "Api.dll"]
`,
    "server/.env.example": `ASPNETCORE_ENVIRONMENT=Development
ConnectionStrings__Default=Host=localhost;Port=5432;Database=stackit;Username=postgres;Password=postgres
App__ClientUrl=http://localhost:3000
# Generate: openssl rand -base64 48
App__JwtSecret=${DEV_JWT_SECRET}
App__AutoCreateTables=true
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

export function dotnetReadme(o: ProjectOptions): string {
  const pm = o.packageManager;
  return `# ${o.projectName}

Scaffolded with **stackit** — \`dotnet-nextjs\` (ASP.NET Core 9 Minimal APIs + EF Core + Scalar + Next.js).

Ships real auth (\`PasswordHasher<User>\`, JWT access/refresh with atomic \`ExecuteUpdateAsync\`
revocation), **Scalar OpenAPI UI** (\`/scalar/v1\`), xUnit \`WebApplicationFactory\` tests on SQLite,
and a multi-stage \`Dockerfile\`.

## Quickstart

\`\`\`bash
cd ${o.projectName}
docker compose up -d          # Postgres on 127.0.0.1:5432
${runScript(pm, "dev")}       # .NET API :5000 + Next.js :3000
\`\`\`

- Client: http://localhost:3000
- API: http://localhost:5000/api/health
- Scalar Docs: http://localhost:5000/scalar/v1
`;
}
