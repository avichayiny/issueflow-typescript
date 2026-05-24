# IssueFlow AI & Agent Interaction Log

* **Primary Model Used:** Gemini 3.5 Flash/3.1 Pro (Architect & Prompt Engineering)
* **IDE Assistant:** GitHub Copilot (Code Generation & Autocomplete)

# Phase 0: Architecture Alignment & Roadmap Planning

**Prompt Given to AI, model - Gemini 3.5 Flash:**
"I am starting a home assignment to build 'IssueFlow' using NestJS 11 and TypeScript.The project uses a PostgreSQL database via Docker Compose.

Before we write even one line of code, I want us to create a clear plan. 

Please review the core and extended requirements (User Management, Auth, Projects, Tickets, Comments, Audit logs, workload auto-assignments, priority escalation cron-jobs, CSV import/export, and @mentions).

Please provide a structured, step-by-step planning breaking down how we should model the entities, the dependencies between the modules, and the order of operations to ensure a robust implementation from start to finish. Do not output code blocks yet.

Help divide the assignment into sections to create a work plan so we can work neatly on each feature.

I want to build this system incrementally, feature by feature, using proper Git branches and commits for each module. We will also write unit and integration tests for our core logic.

I have a clean skeleton and everything we do will have to be based on it.
I attached The requirements file and the skeleton, and let's start planning.
" 

# Phase 0: Architecture Understanding & Global Infrastructure Setup

**Prompt Given to AI, model - Gemini 3.5 Flash:**
"I just booted the NestJS starter skeleton and it runs with 0 errors, but looking at src/app.module.ts, the imports array is completely empty. Before we start coding any specific features, I want to make sure I fully understand what I'm working with and the infrastructure I'm working on

Can you please explain:
1. The basic architecture of this skeleton: what is the role of each file in the project and how does a request flow through them from end-to-end?
2. How do we wire up TypeORM inside the empty imports array of app.module.ts to connect to our PostgreSQL container, ensuring that any database entities we create later will be auto-loaded automatically?
3. Based on the requirements document and README, are there any other critical global configurations we should add right now to some file to ensure that everything works properly for us later and we don't run into problems.

Please give me a clear structural breakdown of the skeleton's architecture, and then provide the global code configuration needed for any file so we can complete our base infrastructure."

# Phase 1: user-auth

**Prompt Given to Copilot ,model - Claude 4.5::**
"We are starting Phase 1 of the 'IssueFlow' project on the feature/user-auth branch. At this phase we will implement user managment and authentication.

This is the instructions:
    2.1 User Management 
    The system must support a basic user registry. Each user record acts as the identity behind ticket 
    assignments and comments. 
    Features: 
    • Register a new user with: username, email, full_name, and role (ADMIN or DEVELOPER). 
    • Fetch a user by their id. 
    • Update a user's details (full name, role). 
    • Delete a user. 
    • Fetch all users. 
    Constraints: 
    • Role must be one of: ADMIN, DEVELOPER 
    2.2 Authentication 
    The system must protect all API endpoints using JWT-based authentication. 
    Features: 
    • POST /auth/login - accepts username and password, returns a signed JWT access token. 
    Page 1 of 6 
    IssueFlow | TDP 2026 Home Assignment  |  Confidential 
    • POST /auth/logout - invalidates the current token (server-side deny-list or stateless expiry). 
    • GET /auth/me - returns the profile of the currently authenticated user.

I want to align you with our 3-step execution plan for this phase so you have the full architectural context. Do not generate code blocks yet, just acknowledge that you understand the proccess.

Here is the plan we will execute together step-by-step:
- **Step 1.1 (Users CRUD):** We will implement the Users module based strictly on the README contract. This includes the User Entity (id, username, email, fullName, role as 'ADMIN'/'DEVELOPER'), Create/Update DTOs, and the 5 core CRUD endpoints (including the special `POST /users/update/:userId` contract).
- **Step 1.2 (Auth & JWT):** We will implement JWT authentication, including `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, and apply a global JWT Guard to protect all endpoints except login.
- **Step 1.3 (Testing):** We will write unit tests for our services and an E2E test to verify that unauthenticated requests correctly return a 401 Unauthorized error.

Pat attention to README.md file that have the contract we follow.

Confirm that you understand this entire workflow and are ready to assist me step-by-step."


**Prompt Given to Copilot ,model - Claude 4.5:**
" Let's build Step 1.1 (Users CRUD).

We created users folder and files for user managment in DB.
Please implement the following three files based on the README contract and the indtructions we discussed:
user.entity.ts - for user features
create-user.dto.ts - full class-validator validation for creating a user
update-user.dto.ts - for updating fullName and role

Let me know what tou want to do, and than we will move forward.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"We are moving to Step 1.2 - Auth & JWT.

We need to implement the Auth module with a few specific requirements to match the strict API contract:

The system must protect all API endpoints using JWT-based authentication. 
Features: 
• POST /auth/login - accepts username and password, returns a signed JWT access token. 
Page 1 of 6 
• POST /auth/logout - invalidates the current token (server-side deny-list or stateless expiry). 
• GET /auth/me - returns the profile of the currently authenticated user.

Implement a global JwtAuthGuard that protects ALL endpoints by default, except POST /auth/login.

Follow the readme contract exactly.

Tell me which npm packages I need to install for NestJS JWT and Passport.

Tell me what you want to do and let's move forward.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"We are moving to Step 1.3 - unit and e2e test for users and auth modules.

Please provide the complete TypeScript code for TWO separate test files: 
1. test/auth.e2e-spec.ts 
2. test/users.e2e-spec.ts

Please implement the following tests:

Authentication Flow: 
Verify that all endpoints are locked by default (return 401 without a token).Test a complete user journey: creating a new user, logging in with their credentials to get a JWT, and using that JWT to successfully fetch the user's profile on /auth/me. Make sure we don't accidentally leak the password field in the response when a user is created.

Users CRUD:
Test that an authenticated user can perform the full CRUD operations on the /users routes (Get all, Get by ID, Update, and Delete) as defined in our initial setup.

Please ensure the NestJS application and database cleanups are handled correctly so the tests run smoothly without hanging.
"

# Phase 1: core entities - projects, tickets and comments
**Prompt Given to AI, model - Gemini 3.5 Flash:**
"We finished phase 1 and now we moving to phase 2.

We want in this phase to create and define the entities - projects, tickets and comments, the relations between them and the DB , and to create their unit and e2e tests.

Let's plan again this phase to sub steps and think on efficient proccess of work, and help me write prompt to copilot agent that gives it a context of that phase.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"We are starting Phase 2 of the 'IssueFlow' project on the feature/phase_2_core-entities branch. In this phase, we will implement the entire core domain logic: Projects, Tickets, and Comments.

These are the entity definitions in the assignment instructions:
    2.3 Project Management 
    Projects are the top-level containers that group related tickets together. 
    Features: 
    • Create a new project with: name, description, and owner (a userId). 
    • Fetch a project by id. 
    • Update a project's name or description. 
    • Delete a project. 
    • Fetch all projects. 
    2.4 Ticket Management 
    Tickets (also called issues) are the core work items tracked in the system. Each ticket belongs to 
    exactly one project. 
    Features: 
    • Create a ticket with: title, description, status, priority, type, projectId, and 
    optional assigneeId. 
    • Fetch a ticket by its id. 
    • Update a ticket's fields (title, description, status, priority, assigneeId). 
    • Delete a ticket. 
    • Fetch all tickets belonging to a given project. 
    • Update a ticket - A ticket can’t be updated simultaneously by two users (or more) 
    Constraints: 
    • Status must be one of: TODO, IN_PROGRESS, IN_REVIEW, DONE. 
    • Priority must be one of: LOW, MEDIUM, HIGH, CRITICAL. 
    • Type must be one of: BUG, FEATURE, TECHNICAL. 
    • A ticket can’t be updated once it’s DONE 
    • A ticket's status may only move forward in the lifecycle: TODO → IN_PROGRESS → IN_REVIEW 
    → DONE. Backward transitions are not allowed. 
    2.5 Comment Management 
    Users can leave comments on tickets to provide context, updates, or discussion. 
    Features: 
    • Add a comment to a ticket with: content and authorId. 
    • Fetch all comments for a given ticket. 
    • Update the content of an existing comment. 
    • Delete a comment. 
    • Two users can’t edit a comment in the same time (Admin/ Developer) 

Here is the quick roadmap of what we will build step-by-step:
1. Step 2.1: Entities & Relations (Project, Ticket, Comment entities with TypeORM relations, soft-delete fields, and @VersionColumn for optimistic locking).
2. Step 2.2: Business Logic & CRUD (REST APIs, class-validator DTOs, forward-only ticket status transitions, and locking DONE tickets).
3. Step 2.3: Testing (Unit tests for status rules and E2E tests for concurrency/soft-delete).

Pat attention to README.md file that have the contract we follow.

Do NOT generate any code blocks or controllers yet. Just acknowledge that you understand the 3 steps of this phase, and tell me if you are ready to start with Step 2.1.

**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's implement Step 2.1: Entities & Relations.

I have generated the modules, controllers, services, and spec files for projects, tickets, and comments.

Please generate the complete, clean TypeScript code for only the following files inside their respective `entities` folders:

1. Project Entity:
   - Fields: id, name, description.
   - Relations: owner (ManyToOne with User) and tickets (OneToMany with Ticket).
   - Infrastructure: Add @DeleteDateColumn() for soft-delete support.

2. Ticket Entity:
   - Fields: id, title, description, status (Enum: TODO, IN_PROGRESS, IN_REVIEW, DONE), priority (Enum: LOW, MEDIUM, HIGH, CRITICAL), type (Enum: BUG, FEATURE, TECHNICAL), dueDate (Date, optional), and isOverdue (boolean, default false).
   - Relations: project (ManyToOne with Project) and assignee (ManyToOne with User, optional).
   - Infrastructure: Add @VersionColumn() for optimistic locking and @DeleteDateColumn() for soft-delete.

3. Comment Entity:
   - Fields: id, content.
   - Relations: ticket (ManyToOne with Ticket) and author (ManyToOne with User).
   - Infrastructure: Add @VersionColumn() for optimistic locking.

Also in user module, define the relations to the new entities.

Please provide only the updated entity files and the necessary TypeScript enums with proper TypeORM annotations. Do not generate DTOs or services yet.


**Prompt Given to Copilot ,model - Claude 4.5:**
Let's implement Step 2.2 - Business Logic & CRUD for the core modules.
Let's start with projects module.
Following the README contract, we need to implement full CRUD and the Admin Soft-Delete features. Please generate the code for the DTOs, Service, and Controller:

1. DTOs: Create CreateProjectDto and UpdateProjectDto with class-validator validation (name, description, ownerId).
2. Service: Implement standard CRUD, ensuring soft-deleted projects are automatically filtered out from normal queries. Add findDeleted() and restore() methods for ADMIN users only.
3. Controller: Map all endpoints exactly to the README contract.

Please secure all endpoints with our JWT Auth Guard from Phase 1, and restrict the delete/restore endpoints to the 'ADMIN' role. Do not touch tickets or comments yet.


**Prompt Given to Copilot ,model - Claude 4.5:**
Let's continue with tickets module.
Following the README contract, we need to implement full CRUD  Please generate the code for the DTOs, Service, and Controller:

1. DTOs: Create CreateTicketDto and UpdateTicketDto using class-validatorEnforce explicit enums validation for status, priority, and type.

2. Service: Implement CRUD. Note that fetching all active or deleted tickets must be filtered by projectId (via query params). Constraint 1: Validate that the linked Project and Assignee (User) exist. Constraint 2: A ticket CANNOT be updated once its status is 'DONE'. Constraint 3: Status transitions must only move FORWARD: TODO → IN_PROGRESS → IN_REVIEW → DONE. Backward transitions must throw a BadRequestException. Support softDelete(), findDeleted(), and restore().

3. Controller: Map all endpoints exactly to the README contract.

Secure all routes with our JwtAuthGuard and ensure ADMIN-only endpoints check for role === 'ADMIN'. Do not touch comments yet.


**Prompt Given to Copilot ,model - Claude 4.5:**
Let's continue with the Comments module.
Following the README contract, please generate the code for the DTOs, Service, and Controller:

1. DTOs: Create CreateCommentDto and UpdateCommentDto with class-validator validation for the content and authorId fields.

2. Service: Implement CRUD. 
   - Ensure fetching all comments is filtered by ticketId.
   - Constraint 1: Validate that the linked Ticket and Author (User) exist.
   - Constraint 2: Prevent simultaneous updates (Optimistic Locking) on comment edit, throwing a BadRequestException if a conflict occurs.

3. Controller: Map all endpoints strictly to the nested README contract.

Secure all routes with our JwtAuthGuard. Do not touch extended features yet.


**Prompt Given to Copilot ,model - Claude 4.5:**
Let's implement Step 2.3 - Unit and E2E Testing for the modules.

Starting with Projects module.

Please generate the code for:
1. src/projects/projects.service.spec.ts (Unit Test): Mock repositories and test that create() works when the owner exists, but throws NotFoundException if the ownerId doesn't exist. Test that findOne() and remove() (soft-delete) work as expected.
2. test/projects.e2e-spec.ts (E2E Test): Test the HTTP endpoints (POST, GET, PATCH, DELETE) using supertest. Ensure they are protected by JwtAuthGuard (return 401 without token) and return 200 OK according to the README contract.

Please provide the clean and complete testing code using Jest.

**Prompt Given to Copilot ,model - Claude 4.5:**
Let's continue with Tickets module.

Please generate the code for src/tickets/tickets.service.spec.ts using Jest:
1. Mock Ticket, Project, and User repositories.
2. Test create(): Successfully creates a ticket when project exists.
3. Test update() constraints: 
   - Throws BadRequestException if the ticket status is already 'DONE'.
   - Throws BadRequestException on backward status transitions (e.g., IN_REVIEW → IN_PROGRESS).
   - Allows valid forward status transitions (e.g., TODO → IN_PROGRESS).

Provide complete, clean testing code.

**Prompt Given to Copilot ,model - Claude 4.5:**
Let's continue with Comments module.

Please generate the code for:
1. src/comments/comments.service.spec.ts (Unit Test): Mock repositories and test that create() works when ticket and author exist. Test that update() throws BadRequestException if a concurrent update conflict occurs.
2. src/comments/comments.controller.spec.ts (Controller Unit Test): Test that create() and findAllByTicket() correctly parse params and forward calls to the service.
3. test/comments.e2e-spec.ts (E2E Test): Test nested HTTP endpoints using supertest. Ensure they are protected by JwtAuthGuard and return 200 OK with empty bodies on PATCH/DELETE according to the README contract.

Please provide clean and complete testing code using Jest.

# 🛠️ System Instructions & AI Skills Applied

To ensure high-quality code generation and strict compliance with the assignment guidelines, the following system rules and architectural constraints were enforced throughout the interactions:

1. **Contract-First Enforcement:** The AI was explicitly instructed to prioritize the API contracts defined in `README.md` over generic NestJS patterns (e.g., matching custom route signatures like `POST /users/update/:userId`).
2. **Strict Encapsulation:** Zero tolerance for sensitive data leakage. The AI was directed to verify that Entity definitions and interceptors/guards ensure the `password` field is never sent back over the network.
3. **Framework Best Practices:** Leveraged NestJS dependency injection context for building isolated unit test metadata blocks, using `getRepositoryToken` to introduce clean unit double mocks instead of polluting the production database container.


