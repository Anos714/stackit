import type { ProjectOptions } from "../types/index.ts";
import type { FileMap } from "../utils/fs.ts";
import { runScript } from "./common.ts";

/*
 * Laravel API + Next.js stack: PHP 8.3+, Laravel 12 API, Eloquent + Postgres, Mailpit.
 *
 * Auth choice: JWT access + refresh tokens (firebase/php-jwt) with atomic conditional
 * revocation in the `refresh_tokens` table, matching the shared Next.js client contract
 * (`/api/auth/{signup,login,refresh,logout,me}` and `{ detail }` error shape).
 *
 * Also ships Form Requests, API Resources, Mailpit in docker-compose.yml (local email
 * testing at :8025), PHPUnit/Feature tests, and a multi-stage Dockerfile.
 */

const DEV_JWT_SECRET = "dev-only-change-me-replace-before-production-32b";

export const LARAVEL_GITIGNORE_EXTRA = `# next.js
.next/
next-env.d.ts
*.tsbuildinfo

# php / laravel
server/vendor/
server/bootstrap/cache/*.php
server/storage/logs/*.log
`;

export function laravelRootPackageJson(o: ProjectOptions): string {
  const pm = o.packageManager;
  return (
    JSON.stringify(
      {
        name: o.projectName,
        version: "0.1.0",
        private: true,
        type: "module",
        scripts: {
          dev: `concurrently "cd server && php artisan serve --port=5000" "cd client && ${runScript(pm, "dev")}"`,
          "dev:api": "cd server && php artisan serve --port=5000",
          "dev:client": `cd client && ${runScript(pm, "dev")}`,
          "db:up": "docker compose up -d",
          "db:down": "docker compose down",
          "db:migrate": "cd server && php artisan migrate",
          test: "cd server && ./vendor/bin/phpunit",
          lint: "cd server && ./vendor/bin/pint --test",
          build: `cd client && ${runScript(pm, "build")}`,
        },
        devDependencies: { concurrently: "^9.1.2" },
      },
      null,
      2,
    ) + "\n"
  );
}

export function laravelFiles(o: ProjectOptions): FileMap {
  return {
    "server/composer.json": `{
  "name": "stackit/${o.projectName}",
  "type": "project",
  "description": "Laravel 12 API with JWT access/refresh rotation and Mailpit",
  "license": "MIT",
  "require": {
    "php": "^8.3",
    "firebase/php-jwt": "^7.0",
    "laravel/framework": "^12.0"
  },
  "require-dev": {
    "laravel/pint": "^1.21",
    "mockery/mockery": "^1.6",
    "phpunit/phpunit": "^11.5"
  },
  "autoload": {
    "psr-4": {
      "App\\\\": "app/",
      "Database\\\\Seeders\\\\": "database/seeders/"
    }
  },
  "autoload-dev": {
    "psr-4": {
      "Tests\\\\": "tests/"
    }
  },
  "scripts": {
    "test": "./vendor/bin/phpunit",
    "lint": "./vendor/bin/pint --test"
  },
  "config": {
    "optimize-autoloader": true,
    "preferred-install": "dist",
    "sort-packages": true
  },
  "minimum-stability": "stable",
  "prefer-stable": true
}
`,
    "server/artisan": `#!/usr/bin/env php
<?php

use Illuminate\\Foundation\\Application;
use Symfony\\Component\\Console\\Input\\ArgvInput;

define('LARAVEL_START', microtime(true));

require __DIR__.'/vendor/autoload.php';

/** @var Application $app */
$app = require_once __DIR__.'/bootstrap/app.php';

exit($app->handleCommand(new ArgvInput));
`,
    "server/bootstrap/app.php": `<?php

use App\\Http\\Middleware\\JwtAuthMiddleware;
use Illuminate\\Foundation\\Application;
use Illuminate\\Foundation\\Configuration\\Exceptions;
use Illuminate\\Foundation\\Configuration\\Middleware;
use Illuminate\\Http\\Request;
use Illuminate\\Validation\\ValidationException;
use Symfony\\Component\\HttpKernel\\Exception\\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        apiPrefix: 'api',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'jwt' => JwtAuthMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (ValidationException $e, Request $request) {
            if ($request->is('api/*')) {
                $first = collect($e->errors())->flatten()->first() ?? 'Validation failed';
                return response()->json(['detail' => $first], 422);
            }
            return null;
        });

        $exceptions->render(function (HttpExceptionInterface $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json(['detail' => $e->getMessage() ?: 'Request failed'], $e->getStatusCode());
            }
            return null;
        });

        $exceptions->render(function (Throwable $e, Request $request) {
            if ($request->is('api/*')) {
                $detail = config('app.debug') ? $e->getMessage() : 'Internal server error';
                return response()->json(['detail' => $detail], 500);
            }
            return null;
        });
    })
    ->create();
`,
    "server/config/jwt.php": `<?php

$secret = env('JWT_SECRET', '${DEV_JWT_SECRET}');
$env = strtolower((string) env('APP_ENV', 'local'));
$isDev = in_array($env, ['local', 'development', 'dev', 'testing'], true);

if (!$isDev && ($secret === '${DEV_JWT_SECRET}' || strlen($secret) < 32)) {
    throw new RuntimeException('Set a strong JWT_SECRET (>= 32 chars) outside development.');
}

return [
    'secret' => $secret,
    'access_ttl_minutes' => (int) env('ACCESS_TOKEN_EXPIRE_MINUTES', 15),
    'refresh_ttl_days' => (int) env('REFRESH_TOKEN_EXPIRE_DAYS', 7),
];
`,
    "server/config/cors.php": `<?php

return [
    'paths' => ['api/*'],
    'allowed_methods' => ['*'],
    'allowed_origins' => [env('CLIENT_URL', 'http://localhost:3000')],
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => true,
];
`,
    "server/database/migrations/2026_01_01_000001_create_users_and_refresh_tokens_tables.php": `<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('email', 255)->unique();
            $table->string('full_name', 80);
            $table->string('hashed_password', 255);
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
        });

        Schema::create('refresh_tokens', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->uuid('user_id')->index();
            $table->string('jti', 64)->unique();
            $table->boolean('revoked')->default(false);
            $table->timestampTz('expires_at');
            $table->timestampsTz();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('refresh_tokens');
        Schema::dropIfExists('users');
    }
};
`,
    "server/app/Models/User.php": `<?php

namespace App\\Models;

use Illuminate\\Database\\Eloquent\\Concerns\\HasUuids;
use Illuminate\\Database\\Eloquent\\Model;

class User extends Model
{
    use HasUuids;

    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'email',
        'full_name',
        'hashed_password',
        'is_active',
    ];

    protected $hidden = ['hashed_password'];

    protected $casts = [
        'is_active' => 'boolean',
    ];
}
`,
    "server/app/Models/RefreshToken.php": `<?php

namespace App\\Models;

use Illuminate\\Database\\Eloquent\\Concerns\\HasUuids;
use Illuminate\\Database\\Eloquent\\Model;

class RefreshToken extends Model
{
    use HasUuids;

    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'user_id',
        'jti',
        'revoked',
        'expires_at',
    ];

    protected $casts = [
        'revoked' => 'boolean',
        'expires_at' => 'datetime',
    ];
}
`,
    "server/app/Services/JwtService.php": `<?php

namespace App\\Services;

use Firebase\\JWT\\JWT;
use Firebase\\JWT\\Key;
use Illuminate\\Support\\Str;
use RuntimeException;

class JwtService
{
    /** @return array{token: string, jti: string} */
    public function sign(string $subject, string $type, int $ttlSeconds): array
    {
        $jti = Str::uuid()->toString();
        $now = time();
        $payload = [
            'sub' => $subject,
            'type' => $type,
            'jti' => $jti,
            'iat' => $now,
            'exp' => $now + $ttlSeconds,
        ];
        $token = JWT::encode($payload, (string) config('jwt.secret'), 'HS256');
        return ['token' => $token, 'jti' => $jti];
    }

    /** @return array{sub: string, type: string, jti: string} */
    public function verify(string $raw, string $expectedType): array
    {
        $decoded = JWT::decode($raw, new Key((string) config('jwt.secret'), 'HS256'));
        if (($decoded->type ?? null) !== $expectedType || empty($decoded->sub) || empty($decoded->jti)) {
            throw new RuntimeException('Invalid token claims');
        }
        return [
            'sub' => (string) $decoded->sub,
            'type' => (string) $decoded->type,
            'jti' => (string) $decoded->jti,
        ];
    }
}
`,
    "server/app/Http/Middleware/JwtAuthMiddleware.php": `<?php

namespace App\\Http\\Middleware;

use App\\Models\\User;
use App\\Services\\JwtService;
use Closure;
use Illuminate\\Http\\Request;
use Symfony\\Component\\HttpFoundation\\Response;
use Throwable;

class JwtAuthMiddleware
{
    public function __construct(private readonly JwtService $jwt) {}

    public function handle(Request $request, Closure $next): Response
    {
        $header = $request->header('Authorization', '');
        if (!str_starts_with($header, 'Bearer ')) {
            return response()->json(['detail' => 'Not authenticated'], 401);
        }

        try {
            $claims = $this->jwt->verify(substr($header, 7), 'access');
        } catch (Throwable) {
            return response()->json(['detail' => 'Invalid or expired token'], 401);
        }

        $user = User::query()->find($claims['sub']);
        if (!$user || !$user->is_active) {
            return response()->json(['detail' => 'User not found or inactive'], 401);
        }

        $request->attributes->set('auth_user', $user);
        return $next($request);
    }
}
`,
    "server/app/Http/Requests/SignupRequest.php": `<?php

namespace App\\Http\\Requests;

use Illuminate\\Foundation\\Http\\FormRequest;

class SignupRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, string>> */
    public function rules(): array
    {
        return [
            'email' => ['required', 'email', 'max:255'],
            'full_name' => ['required', 'string', 'min:1', 'max:80'],
            'password' => ['required', 'string', 'min:8', 'max:128'],
        ];
    }
}
`,
    "server/app/Http/Requests/LoginRequest.php": `<?php

namespace App\\Http\\Requests;

use Illuminate\\Foundation\\Http\\FormRequest;

class LoginRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, string>> */
    public function rules(): array
    {
        return [
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:1', 'max:128'],
        ];
    }
}
`,
    "server/app/Http/Resources/UserResource.php": `<?php

namespace App\\Http\\Resources;

use Illuminate\\Http\\Request;
use Illuminate\\Http\\Resources\\Json\\JsonResource;

class UserResource extends JsonResource
{
    public static $wrap = null;

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'email' => $this->email,
            'full_name' => $this->full_name,
            'is_active' => (bool) $this->is_active,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
`,
    "server/app/Http/Controllers/HealthController.php": `<?php

namespace App\\Http\\Controllers;

use Illuminate\\Http\\JsonResponse;
use Illuminate\\Support\\Facades\\DB;
use Throwable;

class HealthController
{
    public function health(): JsonResponse
    {
        return response()->json([
            'status' => 'ok',
            'uptime' => round(microtime(true) - (defined('LARAVEL_START') ? LARAVEL_START : microtime(true)), 3),
        ]);
    }

    public function ready(): JsonResponse
    {
        try {
            DB::select('SELECT 1');
            return response()->json(['status' => 'ready', 'database' => 'ok']);
        } catch (Throwable) {
            return response()->json(['detail' => 'database unavailable'], 503);
        }
    }
}
`,
    "server/app/Http/Controllers/AuthController.php": `<?php

namespace App\\Http\\Controllers;

use App\\Http\\Requests\\LoginRequest;
use App\\Http\\Requests\\SignupRequest;
use App\\Http\\Resources\\UserResource;
use App\\Models\\RefreshToken;
use App\\Models\\User;
use App\\Services\\JwtService;
use Illuminate\\Http\\JsonResponse;
use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\Hash;
use Illuminate\\Support\\Str;
use Throwable;

class AuthController
{
    public function __construct(private readonly JwtService $jwt) {}

    public function signup(SignupRequest $request): JsonResponse
    {
        $email = strtolower(trim($request->validated('email')));
        if (User::query()->where('email', $email)->exists()) {
            return response()->json(['detail' => 'Email already registered'], 409);
        }

        $user = User::query()->create([
            'id' => Str::uuid()->toString(),
            'email' => $email,
            'full_name' => trim($request->validated('full_name')),
            'hashed_password' => Hash::make($request->validated('password')),
            'is_active' => true,
        ]);

        return (new UserResource($user))->response()->setStatusCode(201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $email = strtolower(trim($request->validated('email')));
        $user = User::query()->where('email', $email)->first();
        if (!$user || !Hash::check($request->validated('password'), $user->hashed_password)) {
            return response()->json(['detail' => 'Incorrect email or password'], 401);
        }
        if (!$user->is_active) {
            return response()->json(['detail' => 'Inactive user'], 403);
        }

        return response()->json($this->issueTokens($user));
    }

    public function refresh(Request $request): JsonResponse
    {
        $raw = (string) $request->input('refresh_token', '');
        try {
            $claims = $this->jwt->verify($raw, 'refresh');
        } catch (Throwable) {
            return response()->json(['detail' => 'Invalid or expired token'], 401);
        }

        $stored = RefreshToken::query()->where('jti', $claims['jti'])->first();
        if (!$stored || $stored->revoked) {
            return response()->json(['detail' => 'Refresh token has been revoked'], 401);
        }
        if ($stored->expires_at->isPast()) {
            return response()->json(['detail' => 'Refresh token has expired'], 401);
        }

        $user = User::query()->find($claims['sub']);
        if (!$user || !$user->is_active) {
            return response()->json(['detail' => 'User not found or inactive'], 401);
        }

        // Atomic conditional revocation prevents concurrent refresh-token replay.
        $updated = RefreshToken::query()
            ->where('jti', $claims['jti'])
            ->where('revoked', false)
            ->update(['revoked' => true]);

        if ($updated !== 1) {
            return response()->json(['detail' => 'Refresh token has been revoked'], 401);
        }

        return response()->json($this->issueTokens($user));
    }

    public function logout(Request $request): JsonResponse
    {
        try {
            $claims = $this->jwt->verify((string) $request->input('refresh_token', ''), 'refresh');
            RefreshToken::query()
                ->where('jti', $claims['jti'])
                ->where('revoked', false)
                ->update(['revoked' => true]);
        } catch (Throwable) {
            // Idempotent logout.
        }

        return response()->json(['message' => 'Logged out']);
    }

    public function me(Request $request): UserResource
    {
        return new UserResource($request->attributes->get('auth_user'));
    }

    /** @return array<string, mixed> */
    private function issueTokens(User $user): array
    {
        $accessTtl = (int) config('jwt.access_ttl_minutes') * 60;
        $refreshTtl = (int) config('jwt.refresh_ttl_days') * 86400;

        $access = $this->jwt->sign($user->id, 'access', $accessTtl);
        $refresh = $this->jwt->sign($user->id, 'refresh', $refreshTtl);

        RefreshToken::query()->create([
            'id' => Str::uuid()->toString(),
            'user_id' => $user->id,
            'jti' => $refresh['jti'],
            'revoked' => false,
            'expires_at' => now()->addSeconds($refreshTtl),
        ]);

        return [
            'access_token' => $access['token'],
            'refresh_token' => $refresh['token'],
            'token_type' => 'bearer',
            'expires_in' => $accessTtl,
        ];
    }
}
`,
    "server/app/Http/Controllers/UsersController.php": `<?php

namespace App\\Http\\Controllers;

use App\\Http\\Resources\\UserResource;
use App\\Models\\User;
use Illuminate\\Http\\JsonResponse;

class UsersController
{
    public function index(): JsonResponse
    {
        $users = User::query()->orderByDesc('created_at')->get();
        return response()->json(UserResource::collection($users));
    }
}
`,
    "server/routes/api.php": `<?php

use App\\Http\\Controllers\\AuthController;
use App\\Http\\Controllers\\HealthController;
use App\\Http\\Controllers\\UsersController;
use Illuminate\\Support\\Facades\\Route;

Route::get('/health', [HealthController::class, 'health']);
Route::get('/health/ready', [HealthController::class, 'ready']);

Route::prefix('auth')->group(function (): void {
    Route::post('/signup', [AuthController::class, 'signup'])->middleware('throttle:30,1');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:30,1');
    Route::post('/refresh', [AuthController::class, 'refresh']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me'])->middleware('jwt');
});

Route::get('/users', [UsersController::class, 'index'])->middleware('jwt');
`,
    "server/phpunit.xml": `<?xml version="1.0" encoding="UTF-8"?>
<phpunit bootstrap="vendor/autoload.php" colors="true">
  <testsuites>
    <testsuite name="Feature">
      <directory>tests/Feature</directory>
    </testsuite>
  </testsuites>
  <php>
    <env name="APP_ENV" value="testing"/>
    <env name="APP_KEY" value="base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="/>
    <env name="CACHE_STORE" value="array"/>
    <env name="DB_CONNECTION" value="sqlite"/>
    <env name="DB_DATABASE" value=":memory:"/>
    <env name="MAIL_MAILER" value="array"/>
    <env name="JWT_SECRET" value="test-secret-that-is-at-least-32-characters-long"/>
  </php>
</phpunit>
`,
    "server/bootstrap/cache/.gitignore": `*\n!.gitignore\n`,
    "server/storage/logs/.gitignore": `*\n!.gitignore\n`,
    "server/storage/framework/cache/data/.gitignore": `*\n!.gitignore\n`,
    "server/storage/framework/sessions/.gitignore": `*\n!.gitignore\n`,
    "server/storage/framework/views/.gitignore": `*\n!.gitignore\n`,
    "server/tests/TestCase.php": `<?php

namespace Tests;

use Illuminate\\Foundation\\Testing\\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
}
`,
    "server/tests/Feature/AuthFlowTest.php": `<?php

namespace Tests\\Feature;

use Illuminate\\Foundation\\Testing\\RefreshDatabase;
use Tests\\TestCase;

class AuthFlowTest extends TestCase
{
    use RefreshDatabase;

    public function test_full_auth_and_rotation_flow(): void
    {
        $this->getJson('/api/health')->assertOk()->assertJsonPath('status', 'ok');
        $this->getJson('/api/users')->assertUnauthorized();

        $signup = [
            'email' => 'ada@example.com',
            'full_name' => 'Ada Lovelace',
            'password' => 'correct-horse-battery',
        ];
        $this->postJson('/api/auth/signup', $signup)
            ->assertCreated()
            ->assertJsonMissingPath('hashed_password');
        $this->postJson('/api/auth/signup', $signup)->assertStatus(409);

        $tokens = $this->postJson('/api/auth/login', [
            'email' => $signup['email'],
            'password' => $signup['password'],
        ])->assertOk()->json();

        $this->withHeader('Authorization', 'Bearer '.$tokens['access_token'])
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('full_name', 'Ada Lovelace');

        $rotated = $this->postJson('/api/auth/refresh', [
            'refresh_token' => $tokens['refresh_token'],
        ])->assertOk()->json();

        $this->postJson('/api/auth/refresh', [
            'refresh_token' => $tokens['refresh_token'],
        ])->assertUnauthorized();

        $this->postJson('/api/auth/logout', [
            'refresh_token' => $rotated['refresh_token'],
        ])->assertOk();

        $this->postJson('/api/auth/refresh', [
            'refresh_token' => $rotated['refresh_token'],
        ])->assertUnauthorized();
    }
}
`,
    "server/Dockerfile": `FROM php:8.3-cli-alpine
RUN apk add --no-cache libpq-dev unzip git && docker-php-ext-install pdo pdo_pgsql
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /app
COPY composer.json ./
RUN composer install --no-dev --no-interaction --optimize-autoloader
COPY . .
EXPOSE 5000
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=5000"]
`,
    "server/.env.example": `APP_NAME="${o.projectName}"
APP_ENV=local
APP_DEBUG=true
APP_KEY=
APP_URL=http://localhost:5000
CLIENT_URL=http://localhost:3000

DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=stackit
DB_USERNAME=postgres
DB_PASSWORD=postgres

# Local Mailpit SMTP (UI at http://localhost:8025)
MAIL_MAILER=smtp
MAIL_HOST=127.0.0.1
MAIL_PORT=1025

# Generate: php -r "echo bin2hex(random_bytes(32)).PHP_EOL;"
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
  mailpit:
    image: axllent/mailpit:latest
    restart: unless-stopped
    ports:
      - "127.0.0.1:1025:1025"
      - "127.0.0.1:8025:8025"
volumes:
  pg-data:
`,
  };
}

export function laravelReadme(o: ProjectOptions): string {
  const pm = o.packageManager;
  return `# ${o.projectName}

Scaffolded with **stackit** — \`laravel\` (Laravel 12 API + Postgres + Mailpit + Next.js App Router).

Uses JWT access/refresh rotation (\`firebase/php-jwt\`) with atomic conditional revocation
so it shares the exact same Next.js auth client contract as FastAPI, NestJS, Elysia, Go chi,
and Rust Axum. Includes Form Requests, API Resources, **Mailpit** for local email testing,
PHPUnit feature tests, Pint formatting, and a \`Dockerfile\`.

## Quickstart

\`\`\`bash
cd ${o.projectName}
cp .env.example server/.env
docker compose up -d          # Postgres :5432 + Mailpit :1025 / UI :8025
cd server && composer install && php artisan key:generate && php artisan migrate && cd ..
${runScript(pm, "dev")}       # Laravel :5000 + Next.js :3000
\`\`\`

- Client: http://localhost:3000
- API: http://localhost:5000/api/health
- Mailpit UI: http://localhost:8025
`;
}
