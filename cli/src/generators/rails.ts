import type { ProjectOptions } from "../types/index.ts";
import type { FileMap } from "../utils/fs.ts";
import { runScript } from "./common.ts";

/*
 * Ruby on Rails 8 API + Next.js stack: ActiveRecord + Postgres + Solid Queue (no Redis!).
 *
 *   - has_secure_password (bcrypt) + JWT HS256 access/refresh with atomic conditional revocation
 *   - Solid Queue background job example (WelcomeEmailJob) without Redis
 *   - Strong params, unified { detail } JSON error shape, CORS, prod secret check
 *   - RSpec request specs, RuboCop config, multi-stage Dockerfile
 */

const DEV_JWT_SECRET = "dev-only-change-me-replace-before-production-32b";

export const RAILS_GITIGNORE_EXTRA = `# next.js
.next/
next-env.d.ts
*.tsbuildinfo

# ruby / rails
server/vendor/bundle/
server/log/*.log
server/tmp/
`;

export function railsRootPackageJson(o: ProjectOptions): string {
  const pm = o.packageManager;
  return (
    JSON.stringify(
      {
        name: o.projectName,
        version: "0.1.0",
        private: true,
        type: "module",
        scripts: {
          dev: `concurrently "cd server && bundle exec rails server -p 5000" "cd client && ${runScript(pm, "dev")}"`,
          "dev:api": "cd server && bundle exec rails server -p 5000",
          "dev:client": `cd client && ${runScript(pm, "dev")}`,
          "db:up": "docker compose up -d",
          "db:down": "docker compose down",
          "db:migrate": "cd server && bundle exec rails db:migrate",
          test: "cd server && bundle exec rspec",
          lint: "cd server && bundle exec rubocop",
          build: `cd client && ${runScript(pm, "build")}`,
        },
        devDependencies: { concurrently: "^9.1.2" },
      },
      null,
      2,
    ) + "\n"
  );
}

export function railsFiles(o: ProjectOptions): FileMap {
  return {
    "server/Gemfile": `source "https://rubygems.org"

ruby ">= 3.3.0"

gem "rails", "~> 8.0"
gem "pg", "~> 1.5"
gem "puma", ">= 6.4"
gem "bcrypt", "~> 3.1.20"
gem "jwt", "~> 2.9"
gem "rack-cors", "~> 2.0"
gem "solid_queue", "~> 1.1"

group :development, :test do
  gem "rspec-rails", "~> 7.1"
  gem "rubocop-rails-omakase", require: false
  gem "sqlite3", "~> 2.5"
end
`,
    "server/.rubocop.yml": `inherit_gem:
  rubocop-rails-omakase: rubocop.yml
`,
    "server/config/routes.rb": `Rails.application.routes.draw do
  namespace :api do
    get "health", to: "health#show"
    get "health/ready", to: "health#ready"

    post "auth/signup", to: "auth#signup"
    post "auth/login", to: "auth#login"
    post "auth/refresh", to: "auth#refresh"
    post "auth/logout", to: "auth#logout"
    get "auth/me", to: "auth#me"

    get "users", to: "users#index"
  end
end
`,
    "server/config/database.yml": `default: &default
  adapter: postgresql
  encoding: unicode
  pool: <%= ENV.fetch("RAILS_MAX_THREADS", 5) %>
  url: <%= ENV.fetch("DATABASE_URL", "postgres://postgres:postgres@127.0.0.1:5432/stackit") %>

development:
  <<: *default

test:
  adapter: sqlite3
  database: ":memory:"

production:
  <<: *default
`,
    "server/config/initializers/cors.rb": `Rails.application.config.middleware.insert_before 0, Rack::Cors do
  allow do
    origins ENV.fetch("CLIENT_URL", "http://localhost:3000")
    resource "/api/*",
      headers: :any,
      methods: %i[get post put patch delete options head],
      credentials: true
  end
end
`,
    "server/config/initializers/jwt.rb": `DEV_JWT_SECRET = "${DEV_JWT_SECRET}".freeze

jwt_secret = ENV.fetch("JWT_SECRET", DEV_JWT_SECRET)
if Rails.env.production? && (jwt_secret == DEV_JWT_SECRET || jwt_secret.length < 32)
  raise "Set a strong JWT_SECRET (>= 32 chars) in production"
end

Rails.application.config.x.jwt_secret = jwt_secret
Rails.application.config.x.access_token_minutes = ENV.fetch("ACCESS_TOKEN_EXPIRE_MINUTES", "15").to_i
Rails.application.config.x.refresh_token_days = ENV.fetch("REFRESH_TOKEN_EXPIRE_DAYS", "7").to_i
`,
    "server/db/migrate/20260101000001_create_users_and_refresh_tokens.rb": `class CreateUsersAndRefreshTokens < ActiveRecord::Migration[8.0]
  def change
    create_table :users, id: :string do |t|
      t.string :email, null: false, limit: 255
      t.string :full_name, null: false, limit: 80
      t.string :password_digest, null: false
      t.boolean :is_active, null: false, default: true
      t.timestamps
    end
    add_index :users, :email, unique: true

    create_table :refresh_tokens, id: :string do |t|
      t.string :user_id, null: false
      t.string :jti, null: false, limit: 64
      t.boolean :revoked, null: false, default: false
      t.datetime :expires_at, null: false
      t.timestamps
    end
    add_index :refresh_tokens, :jti, unique: true
    add_index :refresh_tokens, :user_id
    add_foreign_key :refresh_tokens, :users, on_delete: :cascade
  end
end
`,
    "server/app/models/user.rb": `class User < ApplicationRecord
  has_secure_password

  has_many :refresh_tokens, dependent: :destroy

  before_validation { self.email = email.to_s.strip.downcase }

  validates :email, presence: true, uniqueness: true, format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :full_name, presence: true, length: { minimum: 1, maximum: 80 }
  validates :password, length: { minimum: 8, maximum: 128 }, if: -> { new_record? || password.present? }

  def as_api_json
    {
      id: id,
      email: email,
      full_name: full_name,
      is_active: is_active,
      created_at: created_at.utc.iso8601
    }
  end
end
`,
    "server/app/models/refresh_token.rb": `class RefreshToken < ApplicationRecord
  belongs_to :user

  validates :jti, presence: true, uniqueness: true
  validates :expires_at, presence: true
end
`,
    "server/app/services/jwt_service.rb": `require "securerandom"

class JwtService
  class TokenError < StandardError; end

  def self.sign(subject:, type:, ttl_seconds:)
    jti = SecureRandom.uuid
    now = Time.now.to_i
    payload = {
      sub: subject,
      type: type,
      jti: jti,
      iat: now,
      exp: now + ttl_seconds
    }
    token = JWT.encode(payload, secret, "HS256")
    [token, jti]
  end

  def self.verify(raw, expected_type:)
    decoded, = JWT.decode(raw, secret, true, algorithm: "HS256")
    raise TokenError, "Expected a #{expected_type} token" unless decoded["type"] == expected_type
    raise TokenError, "Token is missing claims" if decoded["sub"].blank? || decoded["jti"].blank?

    decoded
  rescue JWT::DecodeError, JWT::ExpiredSignature => e
    raise TokenError, e.message
  end

  def self.secret
    Rails.application.config.x.jwt_secret
  end
end
`,
    "server/app/jobs/welcome_email_job.rb": `# Runs on Solid Queue (Postgres-backed Active Job — no Redis required).
class WelcomeEmailJob < ApplicationJob
  queue_as :default

  def perform(user_id)
    user = User.find_by(id: user_id)
    return unless user

    Rails.logger.info("WelcomeEmailJob: queued welcome email for #{user.email}")
  end
end
`,
    "server/app/controllers/application_controller.rb": `class ApplicationController < ActionController::API
  rescue_from StandardError do |err|
    Rails.logger.error("#{err.class}: #{err.message}")
    detail = Rails.env.production? ? "Internal server error" : err.message
    render json: { detail: detail }, status: :internal_server_error
  end

  private

  def authenticate_user!
    header = request.headers["Authorization"].to_s
    return render_error("Not authenticated", :unauthorized) unless header.start_with?("Bearer ")

    claims = JwtService.verify(header.delete_prefix("Bearer "), expected_type: "access")
    user = User.find_by(id: claims["sub"])
    return render_error("User not found or inactive", :unauthorized) unless user&.is_active

    @current_user = user
  rescue JwtService::TokenError => e
    render_error(e.message, :unauthorized)
  end

  def current_user
    @current_user
  end

  def render_error(detail, status)
    render json: { detail: detail }, status: status
  end
end
`,
    "server/app/controllers/api/health_controller.rb": `module Api
  class HealthController < ApplicationController
    STARTED_AT = Process.clock_gettime(Process::CLOCK_MONOTONIC)

    def show
      uptime = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - STARTED_AT).round(3)
      render json: { status: "ok", uptime: uptime }
    end

    def ready
      ActiveRecord::Base.connection.execute("SELECT 1")
      render json: { status: "ready", database: "ok" }
    rescue StandardError
      render_error("database unavailable", :service_unavailable)
    end
  end
end
`,
    "server/app/controllers/api/auth_controller.rb": `require "securerandom"

module Api
  class AuthController < ApplicationController
    before_action :authenticate_user!, only: [:me]

    def signup
      email = params[:email].to_s.strip.downcase
      return render_error("Email already registered", :conflict) if User.exists?(email: email)

      user = User.new(
        id: SecureRandom.uuid,
        email: email,
        full_name: params[:full_name].to_s.strip,
        password: params[:password].to_s
      )

      if user.save
        WelcomeEmailJob.perform_later(user.id)
        render json: user.as_api_json, status: :created
      else
        render_error(user.errors.full_messages.first || "Invalid signup payload", :unprocessable_entity)
      end
    end

    def login
      user = User.find_by(email: params[:email].to_s.strip.downcase)
      return render_error("Incorrect email or password", :unauthorized) unless user&.authenticate(params[:password].to_s)
      return render_error("Inactive user", :forbidden) unless user.is_active

      render json: issue_tokens(user)
    end

    def refresh
      claims = JwtService.verify(params[:refresh_token].to_s, expected_type: "refresh")
      stored = RefreshToken.find_by(jti: claims["jti"])
      return render_error("Refresh token has been revoked", :unauthorized) if stored.nil? || stored.revoked
      return render_error("Refresh token has expired", :unauthorized) if stored.expires_at <= Time.current

      user = User.find_by(id: claims["sub"])
      return render_error("User not found or inactive", :unauthorized) unless user&.is_active

      # Atomic conditional revocation prevents concurrent refresh-token replay.
      updated = RefreshToken.where(id: stored.id, revoked: false).update_all(revoked: true)
      return render_error("Refresh token has been revoked", :unauthorized) unless updated == 1

      render json: issue_tokens(user)
    rescue JwtService::TokenError => e
      render_error(e.message, :unauthorized)
    end

    def logout
      claims = JwtService.verify(params[:refresh_token].to_s, expected_type: "refresh")
      RefreshToken.where(jti: claims["jti"], revoked: false).update_all(revoked: true)
      render json: { message: "Logged out" }
    rescue JwtService::TokenError
      render json: { message: "Logged out" }
    end

    def me
      render json: current_user.as_api_json
    end

    private

    def issue_tokens(user)
      access_ttl = Rails.application.config.x.access_token_minutes * 60
      refresh_ttl = Rails.application.config.x.refresh_token_days * 86_400

      access_token, = JwtService.sign(subject: user.id, type: "access", ttl_seconds: access_ttl)
      refresh_token, jti = JwtService.sign(subject: user.id, type: "refresh", ttl_seconds: refresh_ttl)

      RefreshToken.create!(
        id: SecureRandom.uuid,
        user_id: user.id,
        jti: jti,
        revoked: false,
        expires_at: Time.current + refresh_ttl
      )

      {
        access_token: access_token,
        refresh_token: refresh_token,
        token_type: "bearer",
        expires_in: access_ttl
      }
    end
  end
end
`,
    "server/app/controllers/api/users_controller.rb": `module Api
  class UsersController < ApplicationController
    before_action :authenticate_user!

    def index
      render json: User.order(created_at: :desc).map(&:as_api_json)
    end
  end
end
`,
    "server/spec/requests/auth_spec.rb": `require "rails_helper"

RSpec.describe "Auth API", type: :request do
  let(:signup_payload) do
    { email: "ada@example.com", full_name: "Ada Lovelace", password: "correct-horse-battery" }
  end

  it "runs the full signup, login, me, refresh rotation, and logout flow" do
    get "/api/health"
    expect(response).to have_http_status(:ok)

    get "/api/users"
    expect(response).to have_http_status(:unauthorized)

    post "/api/auth/signup", params: signup_payload, as: :json
    expect(response).to have_http_status(:created)
    expect(response.parsed_body).not_to have_key("password_digest")

    post "/api/auth/signup", params: signup_payload, as: :json
    expect(response).to have_http_status(:conflict)

    post "/api/auth/login", params: { email: signup_payload[:email], password: signup_payload[:password] }, as: :json
    expect(response).to have_http_status(:ok)
    tokens = response.parsed_body

    get "/api/auth/me", headers: { "Authorization" => "Bearer #{tokens['access_token']}" }
    expect(response).to have_http_status(:ok)
    expect(response.parsed_body["full_name"]).to eq("Ada Lovelace")

    post "/api/auth/refresh", params: { refresh_token: tokens["refresh_token"] }, as: :json
    expect(response).to have_http_status(:ok)
    rotated = response.parsed_body

    post "/api/auth/refresh", params: { refresh_token: tokens["refresh_token"] }, as: :json
    expect(response).to have_http_status(:unauthorized)

    post "/api/auth/logout", params: { refresh_token: rotated["refresh_token"] }, as: :json
    expect(response).to have_http_status(:ok)

    post "/api/auth/refresh", params: { refresh_token: rotated["refresh_token"] }, as: :json
    expect(response).to have_http_status(:unauthorized)
  end
end
`,
    "server/Dockerfile": `FROM ruby:3.3-slim AS build
WORKDIR /app
RUN apt-get update -qq && apt-get install --no-install-recommends -y build-essential libpq-dev && rm -rf /var/lib/apt/lists/*
COPY Gemfile ./
RUN bundle install --without development test
COPY . .

FROM ruby:3.3-slim
WORKDIR /app
RUN apt-get update -qq && apt-get install --no-install-recommends -y libpq5 && rm -rf /var/lib/apt/lists/*
COPY --from=build /usr/local/bundle /usr/local/bundle
COPY --from=build /app /app
EXPOSE 5000
CMD ["bundle", "exec", "puma", "-p", "5000"]
`,
    "server/.env.example": `RAILS_ENV=development
CLIENT_URL=http://localhost:3000
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/stackit
# Generate: ruby -rsecurerandom -e "puts SecureRandom.base64(48)"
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

export function railsReadme(o: ProjectOptions): string {
  const pm = o.packageManager;
  return `# ${o.projectName}

Scaffolded with **stackit** — \`rails-nextjs\` (Ruby on Rails 8 API + Postgres + Solid Queue + Next.js).

Ships real auth (\`has_secure_password\` bcrypt, JWT access/refresh with atomic conditional
revocation), **Solid Queue** background jobs (no Redis required!), ActiveRecord migration,
RSpec request specs, RuboCop config, and a multi-stage \`Dockerfile\`.

## Quickstart

\`\`\`bash
cd ${o.projectName}
cp .env.example server/.env
docker compose up -d          # Postgres on 127.0.0.1:5432
cd server && bundle install && bundle exec rails db:migrate && cd ..
${runScript(pm, "dev")}       # Rails :5000 + Next.js :3000
\`\`\`

- Client: http://localhost:3000
- API: http://localhost:5000/api/health
`;
}
