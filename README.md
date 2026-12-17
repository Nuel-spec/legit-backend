# Legit Hair — E-commerce Backend API

A TypeScript and Express REST API for an e-commerce platform, built around customer accounts, seller management, product catalogues, orders, payments, fulfilment, and administration.

The project focuses on backend architecture, secure API design, database management, transactional workflows, and reliable background processing.

[![Backend Checks](https://github.com/Nuel-spec/legit-backend/actions/workflows/ci.yml/badge.svg)](https://github.com/Nuel-spec/legit-backend/actions/workflows/ci.yml)

## Tech Stack

- **Runtime:** Node.js 24
- **Backend:** Express 5
- **Language:** TypeScript
- **Database:** MySQL 8.4 (with MariaDB for local development)
- **Testing:** Unit, API, and database integration tests
- **API documentation:** OpenAPI and Postman
- **Automation:** GitHub Actions

## Core Features

- Authentication, role-based access, and customer account management.
- Seller onboarding, approval workflows, and permissions.
- Product catalogue, inventory management, and image handling.
- Customer and guest baskets, delivery quotations, and checkout.
- Order creation, inventory reservations, and order tracking.
- Payment initialization, verification, webhook handling, and reconciliation.
- Returns, refunds, seller earnings, and payout workflows.
- Reviews, catalogue banners, reporting, and CSV exports.
- Support messaging, notifications, and background workers.
- Health checks, readiness checks, database migrations, and release tooling.

  
## System Architecture

Legit Backend uses a modular, service-oriented architecture built with Node.js, Express and TypeScript.

The application separates HTTP routing, business logic, data access, real-time communication and background processing.

```mermaid
flowchart TB
    Client["Web / Mobile Clients"] --> HTTP["HTTP Server"]
    API["API Clients"] --> HTTP

    subgraph Runtime["Node.js Runtime"]
        Bootstrap["server.ts<br/>Configuration · Logger · Database Pool"]
        App["app.ts<br/>Express 5 · Security · Middleware"]
        HTTP --> App
        Bootstrap --> App

        subgraph Modules["REST API · /api/v1"]
            Auth["Authentication"]
            Sellers["Sellers"]
            Catalogue["Catalogue"]
            Basket["Baskets & Checkout"]
            Orders["Orders"]
            Payments["Payments"]
            Fulfilment["Fulfilment"]
            Earnings["Earnings"]
            Support["Support"]
            Merchandising["Merchandising"]
            Reporting["Reporting"]
        end

        App --> Modules
        Modules --> Services["Business Services"]
        Services --> Repositories["Repositories / Data Access"]

        Socket["Socket.IO<br/>Authenticated WebSocket"]
        App --- Socket

        Workers["Background Workers<br/>Reservations · Email · Marketing"]
        Services --> Workers
    end

    Repositories --> DB[("MySQL 8.4")]
    Workers --> DB
    Payments -.-> Provider["Payment Provider"]
    Socket --> Clients["Connected Clients"]

    DevDB["MariaDB 10.4<br/>Local Development"] -.-> Repositories
```


## Engineering Highlights

- Structured TypeScript application with clearly separated responsibilities.
- Database migrations and controlled development/test database environments.
- Server-side validation and role-based authorization.
- Transactional handling of important order and payment operations.
- Idempotency and recovery procedures for uncertain operations.
- Automated testing and continuous integration.
- API contracts and repeatable Postman test collections.

## Getting Started

**Requirements:** Node.js version specified in `.node-version`, npm, and MySQL 8.4 for compatibility testing and production-target configuration. MariaDB may be used for local development with documented configuration.

Clone and install:

```bash
git clone https://github.com/Nuel-spec/legit-backend.git
cd legit-backend
npm ci
```

Copy `.env.example` to `.env`, configure local database credentials and required environment variables, and never commit real credentials or private environment files.

Run the documented database migrations, then start the development server:

```bash
npm run dev
```

### Verification

```bash
npm run lint
npm run typecheck
npm run build
npm run test:unit
npm run test:api
npm run test:integration
```

See the project documentation for database setup and test requirements.


## Documentation

Project documentation is organised to make the API, architecture, development workflow, and release process easy to explore.

- [API Documentation](docs/api/README.md) — API conventions, endpoints, response formats, and feature-level documentation.
- [OpenAPI Specification](docs/api/openapi.json) — machine-readable API contract.
- [Architecture Decisions](docs/decisions/) — technical decisions and their rationale.
- [Milestone Documentation](docs/milestones/) — implementation scope and progress.
- [MySQL Setup](docs/local-mysql.md) — database setup and configuration.
- [MariaDB Local Development](docs/local-mariadb.md) — local compatibility setup.
- [Release Handover](docs/release-handover.md) — release and operational notes.

## Project Status

The backend has progressed through its documented B01–B12 development milestones. Core application workflows and release-hardening work have been implemented and documented.

However, implementation and automated test evidence do not by themselves establish production readiness. Hosting, domain configuration, deployment approval, and external provider acceptance remain separate release considerations.

## Security

- Do not commit `.env` files, credentials, API keys, or private tokens.
- Use dedicated development and test database accounts.
- Keep production credentials in secure environment configuration.
- Use synthetic data for local testing.

## Author

[Nuel-spec](https://github.com/Nuel-spec)
