# IssueFlow - Setup, Build, and Run Guide

This document outlines the exact steps required to set up, build, and run the IssueFlow backend platform, built with **TypeScript 5.x** and **NestJS 11**.

## Prerequisites
Before running the application, ensure you have the following installed on your environment:
* **Node.js** (v18.x or higher) & **npm** (Node Package Manager) - Required to execute the NestJS framework runtime and manage packages.
* **Docker & Docker Compose** - Required to spin up the local PostgreSQL database container.

---

## Step 1: Install Dependencies
All project libraries, including NestJS 11 and TypeScript 5.x dependencies, are managed via npm. To install them, open your terminal in the project root directory and run:
```bash
npm install
```

## Step 2: Start the Database
The application relies on a local PostgreSQL database instance. Use the provided `compose.yml` file to spin up the database container in detached mode:
```bash
docker-compose up -d
```

## Step 3: Build the Project
To compile the TypeScript 5.x source code into production-ready JavaScript via the NestJS CLI, run:
```bash
npm run build
```

## Step 4: Run the Application
Once the database container is active and the project is built, you can start the RESTful API server.

**Standard Mode**
```bash
npm run start
```


**Development Mode (With Hot-Reload / Watch Mode)**
Highly recommended during development or manual evaluation:
```bash
npm run start:dev
```

**Production Mode**
To run the pre-built compiled JavaScript application:
```bash
npm run start:prod
```

*(The RESTful API gateway will be fully accessible at: http://localhost:3000)*


## Step 5: Run the Tests
IssueFlow comes equipped with an extensive suite of unit and integration tests covering all required business rules and edge cases. Ensure your database container is up before running End-to-End (E2E) tests.

**Run Unit Tests**
To execute isolated unit tests for services, controllers, and entities:
```bash
npm run test
```

**Run End-to-End (E2E) Tests**
To execute full integration and API contract E2E tests:
```bash
npm run test:e2e
```

**Check Code Coverage Report**
To generate the full test coverage matrix (as required by development benchmarks):
```bash
npm run test:cov
```