## Executive Summary & Workflow

This document contains the primary prompts used to architect, plan, and execute the IssueFlow backend system. 

**Note on Iterative Development:** While this log captures the core interactions and major feature developments, numerous smaller, iterative prompts were used during the process for real-time debugging, syntax correction, and minor code refinements with the IDE assistant.

### Project Roadmap
The development was structured into 4 distinct phases to ensure a robust, test-driven implementation:
* **Phase 0: Planning & Architecture** - Aligning on the skeleton structure, database configuration (TypeORM), and setting up the Git branch strategy.
* **Phase 1: Foundation & Auth** - Implementing User management, roles, and securing the system with global JWT authentication.
* **Phase 2: Core Domain** - Building the primary entities (Projects, Tickets, Comments), enforcing status transition rules, and implementing optimistic locking.
* **Phase 3: Extended Features** - Developing complex logic including Audit Logs, Ticket Dependencies, Auto-Assignment (Workload), Auto-Escalation (Cron), CSV Export/Import, and @Mentions.
* **Phase 4: Debugging & Refinement** - Addressing edge cases (physical file storage, robust CSV parsing), fixing DI issues in testing modules, and ensuring 100% pass rate for Unit and E2E tests.

---

# IssueFlow AI & Agent Interaction Log

* **Primary Model Used:** Gemini 3.5 Flash/3.1 Pro (Architect & Prompt Engineering)
* **IDE Assistant:** GitHub Copilot (Code Generation & Autocomplete) - Claude Haiku 4.5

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

**Prompt Given to Copilot ,model - Claude 4.5:**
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

# Phase 2: core entities - projects, tickets and comments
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

Pay attention to README.md file that have the contract we follow.

Do NOT generate any code blocks or controllers yet. Just acknowledge that you understand the 3 steps of this phase, and tell me if you are ready to start with Step 2.1.
"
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
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's implement Step 2.2 - Business Logic & CRUD for the core modules.
Let's start with projects module.
Following the README contract, we need to implement full CRUD and the Admin Soft-Delete features. Please generate the code for the DTOs, Service, and Controller:

1. DTOs: Create CreateProjectDto and UpdateProjectDto with class-validator validation (name, description, ownerId).
2. Service: Implement standard CRUD, ensuring soft-deleted projects are automatically filtered out from normal queries. Add findDeleted() and restore() methods for ADMIN users only.
3. Controller: Map all endpoints exactly to the README contract.

Please secure all endpoints with our JWT Auth Guard from Phase 1, and restrict the delete/restore endpoints to the 'ADMIN' role. Do not touch tickets or comments yet.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's continue with tickets module.
Following the README contract, we need to implement full CRUD  Please generate the code for the DTOs, Service, and Controller:

1. DTOs: Create CreateTicketDto and UpdateTicketDto using class-validatorEnforce explicit enums validation for status, priority, and type.

2. Service: Implement CRUD. Note that fetching all active or deleted tickets must be filtered by projectId (via query params). Constraint 1: Validate that the linked Project and Assignee (User) exist. Constraint 2: A ticket CANNOT be updated once its status is 'DONE'. Constraint 3: Status transitions must only move FORWARD: TODO → IN_PROGRESS → IN_REVIEW → DONE. Backward transitions must throw a BadRequestException. Support softDelete(), findDeleted(), and restore().

3. Controller: Map all endpoints exactly to the README contract.

Secure all routes with our JwtAuthGuard and ensure ADMIN-only endpoints check for role === 'ADMIN'. Do not touch comments yet.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's continue with the Comments module.
Following the README contract, please generate the code for the DTOs, Service, and Controller:

1. DTOs: Create CreateCommentDto and UpdateCommentDto with class-validator validation for the content and authorId fields.

2. Service: Implement CRUD. 
   - Ensure fetching all comments is filtered by ticketId.
   - Constraint 1: Validate that the linked Ticket and Author (User) exist.
   - Constraint 2: Prevent simultaneous updates (Optimistic Locking) on comment edit, throwing a BadRequestException if a conflict occurs.

3. Controller: Map all endpoints strictly to the nested README contract.

Secure all routes with our JwtAuthGuard. Do not touch extended features yet.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's implement Step 2.3 - Unit and E2E Testing for the modules.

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
"
**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's continue with Comments module.

Please generate the code for:
1. src/comments/comments.service.spec.ts (Unit Test): Mock repositories and test that create() works when ticket and author exist. Test that update() throws BadRequestException if a concurrent update conflict occurs.
2. src/comments/comments.controller.spec.ts (Controller Unit Test): Test that create() and findAllByTicket() correctly parse params and forward calls to the service.
3. test/comments.e2e-spec.ts (E2E Test): Test nested HTTP endpoints using supertest. Ensure they are protected by JwtAuthGuard and return 200 OK with empty bodies on PATCH/DELETE according to the README contract.

Please provide clean and complete testing code using Jest.
"

# Phase 3: Extended Features
**Prompt Given to AI, model - Gemini 3.5 Flash:**
"We finished phase 2 and now we moving to phase 3.

After we have created the entities that make up the project, we will now want to implement the following features of the system we are building:
    3.1 Audit log 
    The system must maintain a persistent, append-only record of all state-changing actions performed 
    within the application. This ensures a transparent history of project and ticket evolutions. 
    Features: 
    • All state changing actions should be recorded – those that were manually requested by the user 
    or automatically ran by the system. 
    • Provide an endpoint to retrieve all logs, or filtered by a specific filed. 
    3.2 Ticket Dependencies 
    Tickets can depend on other tickets. A ticket cannot transition to DONE if it has unresolved blockers. 
    Features: 
    • Add a dependency: POST /tickets/{ticketId}/dependencies with body { 
    "blockedBy": 42 } means ticket ticketId is blocked by ticket 42. 
    • List dependencies: GET /tickets/{ticketId}/dependencies returns all tickets this ticket 
    is blocked by. 
    • Remove a dependency: DELETE /tickets/{ticketId}/dependencies/{blockerId}. 
    Constraints: 
    • Both tickets must exist and belong to the same project. 
    3.3 Attachment Management 
    Users can attach files to tickets (e.g. screenshots, logs, design assets).  
    Constraints: 
    • Maximum file size: 10 MB. Uploads exceeding this limit must be rejected. 
    • Allowed file types: image/png, image/jpeg, application/pdf, text/plain. Reject all 
    others. 
    3.4 Ticket Export & Import 
    Support bulk export and import of tickets for project migration, backups, or integrations with external 
    tools. 
    Features: 
    • Export tickets: GET /tickets/export?projectId={id} returns a CSV file with all tickets 
    for the project. Include fields: id, title, description, status, priority, type, 
    assigneeId. 
    • Import tickets: POST /tickets/import accepts a CSV file (multipart/form-data) and 
    creates tickets in bulk. The request must specify the target projectId as a form field. Returns 
    a summary: { "created": 42, "failed": 3, "errors": [...] }. 
    Constraints: 
    • The CSV format must handle commas and quotes inside field values correctly 
    3.5 Soft Delete for Tickets and Projects 
    Page 3 of 6 
    IssueFlow | TDP 2026 Home Assignment  |  Confidential 
    Tickets and projects can only be soft-deleted. Soft-deleted records are hidden from standard API 
    responses but can be recovered or audited. 
    Features: 
    • GET /tickets/deleted?projectId={id} and GET /projects/deleted list only the 
    soft-deleted records (ADMIN only). 
    • POST /tickets/{id}/restore and POST /projects/{id}/restore recover a soft
    deleted record (ADMIN only). 
    3.6 @Mention Mechanism in Comments 
    When a user includes @username inside a comment body, the mentioned user is notified and the 
    association is persisted for later retrieval. 
    Features: 
    • GET /users/{userId}/mentions returns all comments where that user was mentioned, 
    newest first. 
    • Mention metadata is included in each comment response: mentionedUsers: [{ id, 
    username, fullName }]. 
    • On comment update the mention list is re-evaluated: newly added mentions are created, 
    removed mentions are deleted. 
    Constraints: 
    • Mentions are case-insensitive when matching usernames. 
    3.7 Auto-Scheduling Escalation Level on Tickets 
    Tickets are automatically escalated in priority when they remain unresolved past a configured due date.  
    Features: 
    • Ticket creation and update accept an optional dueDate field (ISO-8601 datetime). 
    • For each overdue ticket whose priority is below CRITICAL, the priority is promoted one level: 
    LOW → MEDIUM → HIGH → CRITICAL. 
    • When a ticket reaches CRITICAL and is still overdue, its is_overdue flag is set to true; this 
    flag is visible in all GET responses. 
    Constraints: 
    • Escalation is idempotent: a CRITICAL ticket is never escalated further regardless of how far 
    past due it is. 
    • Escalation only applies to tickets for which dueDate has been set. 
    • A manual priority change by a user (via PATCH /tickets/{id}) resets the auto-escalation 
    state for that ticket (is_overdue is cleared, and the next escalation cycle re-evaluates from the 
    new priority). 
    • Escalation does not transition a ticket's status field; only the priority and is_overdue flag are 
    modified. 
    3.8 Auto Assignment to Users by Workload 
    When a ticket is created without an explicit assigneeId, the system automatically selects the least
    loaded DEVELOPER in the project. 
    Page 4 of 6 
    IssueFlow | TDP 2026 Home Assignment  |  Confidential 
    Features: 
    • On ticket creation, if assigneeId is not provided, the system queries all DEVELOPER. 
    • Workload is defined as the count of non-DONE tickets currently assigned to each user within the 
    same project. 
    • The user with the lowest workload count is auto-assigned. Ties are broken by user registration 
    order (oldest registrant first). 
    • If no DEVELOPER users are linked to the project, the ticket is created with assigneeId = 
    null (unassigned) without error. 
    • GET /projects/{projectId}/workload returns a list of { userId, username, 
    openTicketCount } for all users in the project, sorted by openTicketCount ascending. 
    • Each auto-assignment is recorded in the Audit Log with actor = SYSTEM, action = 
    AUTO_ASSIGN. 
    Constraints: 
    • Only users with role DEVELOPER are candidates for auto-assignment. ADMIN users are 
    excluded. 
    • Auto-assignment can be overridden at any time by explicitly providing assigneeId in a PATCH 
    /tickets/{id} request. 
    • Auto-assignment is not triggered on ticket update, only on creation when assigneeId is 
    absent. 

Please help me plan this phase into sub-phases, and how to properly divide the work in terms of the different features we have. 
Pay attention that we need to create unit and e2e tests to every feature.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"We are starting Phase 3 extended Features of the IssueFlow TypeScript/NestJS project.

These are the features we would like to implement at this stage according to the instructions document:


Our planned implementation strategy for Phase 3 consists of 4 strictly ordered development steps to prevent dependency breaks:
- Phase 3.1: Audit Log Tete & Auto-Assignment (Workload Balancing)
- Phase 3.2: Ticket Dependencies & Soft Delete
- Phase 3.3: @Mentions Mechanism & Auto-Scheduling Escalation (Cron)
- Phase 3.4: Attachment Management & CSV Export/Import

For each step we will implement unit and e2e tests.

Pay attention to README.md file that have the contract we follow.

Do NOT generate any code blocks or controllers yet. Just acknowledge that you understand the 4 steps of this phase, and tell me if you are ready to start with Step 3.1.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's start with Step 3.1 - Part A: The Audit Log Infrastructure.
I have already created the AuditLog entity and module.

I need your help implementing the core infrastructure for it based on these simple requirements:
1. Setup the AuditLog entity to track state-changing actions (CREATE, UPDATE, DELETE, AUTO_ASSIGN) on our entities (PROJECT, TICKET, COMMENT). We need to record who did it (performedBy), whether it was a 'USER' or the 'SYSTEM' (actor), and the timestamp.
2. In the service, add a method to save a new log entry, and a method to fetch logs with optional filters (action, entityType, entityId, actor).
3. In the controller, expose a GET `/audit-logs` endpoint that accepts these optional filters as query params, and protect it with our JwtAuthGuard.
4. Make sure the service is exported from the module so other modules can use it later.

Please provide the clean code for the entity, module, service, and controller.
"
**Prompt Given to Copilot ,model - Claude 4.5:**
"The audit-logs infrastructure is ready. Now let's implement part B - the Auto-Assignment logic and the Workload endpoint for Phase 3.1 (3.8 in instructions file).

Here is what we want to do now:
1. Setup Auto-Assignment: When a new ticket is created without an assignee, the system should automatically pick the best developer. It needs to look at all DEVELOPERs in the project, count how many open (non-DONE) tickets each one has, and give the new ticket to the least loaded developer. If there's a tie, break it by picking the developer who registered first (oldest createdAt).
2. Connect to Audit Logs: Every time the system does this auto-assignment, it must automatically create a log entry with actor: 'SYSTEM' and `action: 'AUTO_ASSIGN'`.
3. Create Workload Endpoint: Add a GET `/projects/:projectId/workload` route that lets us see a list of all developers in a project and their open ticket counts, sorted from the least busy to the busiest.Follow the contract.

Follow the instructions I gave you earlier for this section, and after the contract in the readme file.

Please provide the clean code updates to make this happen.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"Phase 3.1 code is fully working and compiling. Now, let's write the Unit Tests to lock down this feature before moving to Phase 3.2.

Please implement the clean unit test code for:
1. `src/audit-logs/audit-logs.service.spec.ts`: Test that `logAction` successfully saves a log, and `findAll` correctly queries with optional filters.
2. `src/tickets/tickets.service.spec.ts`: Add new tests for our auto-assignment logic. Specifically, test that creating a ticket without an assignee automatically assigns it to the DEVELOPER with the lowest workload, and correctly breaks a tie by picking the older registered developer. Also, verify it triggers the AuditLog creation with actor: 'SYSTEM' and action: 'AUTO_ASSIGN'.

Please provide the code for these two spec files.
"
**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's continue with Phase 3.2 - Ticket Dependencies & Soft Delete
Let's start with Phase A - Ticket Dependencies.

Follow the instructions:
    3.2 Ticket Dependencies 
    Tickets can depend on other tickets. A ticket cannot transition to DONE if it has unresolved blockers. 
    Features: 
    • Add a dependency: POST /tickets/{ticketId}/dependencies with body { 
    "blockedBy": 42 } means ticket ticketId is blocked by ticket 42. 
    • List dependencies: GET /tickets/{ticketId}/dependencies returns all tickets this ticket 
    is blocked by. 
    • Remove a dependency: DELETE /tickets/{ticketId}/dependencies/{blockerId}. 
    Constraints: 
    • Both tickets must exist and belong to the same project. 

Please implement Section 3.2 (Ticket Dependencies) based on these simple rules:

1. Create 3 new endpoints for Ticket Dependencies by the contract in README:
    Ticket Dependencies APIs
    API Description	Endpoint	Request Body	Response Status	Response Body
    Add a dependency	POST /tickets/:ticketId/dependencies	{ "blockedBy": 42 }	200 OK	
    List dependencies	GET /tickets/:ticketId/dependencies		200 OK	[ { "id": 42, "title": "Blocking ticket", "status": "IN_PROGRESS" } ]
    Remove a dependency	DELETE /tickets/:ticketId/dependencies/:blockerId		200 OK

2. Add Business Rules in the Service:
   - When adding a dependency, check that both tickets exist and belong to the SAME project. If not, throw a BadRequestException.
   - When returning the list of dependencies, format the response to return only: id, title, and status.

3. Enforce Status Check on Update:
   - Update the existing ticket update() method: If a user tries to change a ticket status to 'DONE', check its dependencies ('blockedBy' relation).
   - If any blocking ticket is NOT 'DONE', throw a BadRequestException and reject the update.

Please update tickets.controller.ts and tickets.service.ts without changing any existing features.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's continue with Part B - soft delete.

According to the instructions we provided earlier and the endpoints in the contract, you will implement the soft deletion.
Follow the contract:
    Soft Delete APIs
    Tickets and projects support soft delete only — deleted records are hidden from standard responses but can be restored by ADMIN users. Permanent (hard) deletion is not exposed through the API.

    Tickets
    API Description	Endpoint	Request Body	Response Status	Response Body
    List soft-deleted tickets	GET /tickets/deleted?projectId=:projectId		200 OK	[ { "id": 1, "title": "...", "status": "TODO", "priority": "HIGH", "type": "BUG", "projectId": 1 } ]
    Restore a soft-deleted ticket	POST /tickets/:ticketId/restore		200 OK	
    Projects
    API Description	Endpoint	Request Body	Response Status	Response Body
    List soft-deleted projects	GET /projects/deleted		200 OK	[ { "id": 1, "name": "Sample Project", "description": "...", "ownerId": 1 } ]
    Restore a soft-deleted project	POST /projects/:projectId/restore		200 OK	

Also write unit and e2e tests for the whole step 3.2 - Ticket Dependencies & Soft Delete.
choose the right existing file to implement.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's continue with Phase 3.3 - @Mentions Mechanism & Auto-Scheduling Escalation.
Let's start with Phase A - @Mentions Mechanism - 3.6 in instructions file.

Follow these instructions:
    3.6 @Mention Mechanism in Comments 
    When a user includes @username inside a comment body, the mentioned user is notified and the 
    association is persisted for later retrieval. 
    Features: 
    • GET /users/{userId}/mentions returns all comments where that user was mentioned, 
    newest first. 
    • Mention metadata is included in each comment response: mentionedUsers: [{ id, 
    username, fullName }]. 
    • On comment update the mention list is re-evaluated: newly added mentions are created, 
    removed mentions are deleted. 
    Constraints: 
    • Mentions are case-insensitive when matching usernames.

Let's implement by these steps:
1. In `CommentsService:
   - Update create and update to extract usernames from the comment content using a case-insensitive regex (e.g., /@(\w+)/g).
   - Find matching users in the database and populate the mentionedUsers relation. On update, re-evaluate the list (add new ones, remove deleted ones).
2. In UsersController:
   follow the contract:
   Mentions APIs
    API Description	Endpoint	Query Params	Response Status	Response Body
    Get mentions for a user	GET /users/:userId/mentions	Optional: page, pageSize	200 OK	{ "data": [ { "id": 1, "ticketId": 3, "authorId": 2, "content": "Hey @jdoe ...", "mentionedUsers": [{ "id": 1, "username": "jdoe", "fullName": "John Doe" }] } ], "total": 10, "page": 1 }
   - Ensure the response structure matches the assignment contract exactly.
3. Tests:
   - Add unit tests for case-insensitive mention matching in comments, and add an E2E test in test/tickets.e2e-spec.ts to verify the new pagination route.

Please implement the feature. tell me first what you gonna do.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's continue with Part B - Auto-Scheduling, section 3.7 in the instructions file.

These the instructions:
    3.7 Auto-Scheduling Escalation Level on Tickets 
    Tickets are automatically escalated in priority when they remain unresolved past a configured due date.  
    Features: 
    • Ticket creation and update accept an optional dueDate field (ISO-8601 datetime). 
    • For each overdue ticket whose priority is below CRITICAL, the priority is promoted one level: 
    LOW → MEDIUM → HIGH → CRITICAL. 
    • When a ticket reaches CRITICAL and is still overdue, its is_overdue flag is set to true; this 
    flag is visible in all GET responses. 
    Constraints: 
    • Escalation is idempotent: a CRITICAL ticket is never escalated further regardless of how far 
    past due it is. 
    • Escalation only applies to tickets for which dueDate has been set. 
    • A manual priority change by a user (via PATCH /tickets/{id}) resets the auto-escalation 
    state for that ticket (is_overdue is cleared, and the next escalation cycle re-evaluates from the 
    new priority). 
    • Escalation does not transition a ticket's status field; only the priority and is_overdue flag are 
    modified.

I already implemented the fields in ticket entity. Now we need to implement the business logic.

Please do it. Implement the escalation logic with Cron job, and the manual priority change by update.
Also implement unit and e2e tests.
"
**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's continue with Phase 3.4 - Attachment Management & Ticket Export & Import.
Let's start with Phase A - Attachment Management - 3.3 in instructions file.

Follow the instructions:
    Attachment Management 
    Users can attach files to tickets (e.g. screenshots, logs, design assets).  
    Constraints: 
    • Maximum file size: 10 MB. Uploads exceeding this limit must be rejected. 
    • Allowed file types: image/png, image/jpeg, application/pdf, text/plain. Reject all 
    others. 

Please implement the endpoins by the contract:
    Attachments APIs
    API Description	Endpoint	Request Body	Response Status	Response Body
    Upload attachment	POST /tickets/:ticketId/attachments	multipart/form-data: file	200 OK	{ "id": 1, "ticketId": 1, "filename": "screenshot.png", "contentType": "image/png" }
    Delete attachment	DELETE /tickets/:ticketId/attachments/:attachmentId		200 OK	

Create or verify Attachment entity (if not exists) with fields: id, filename, contentType, ticketId, and a ManyToOne relation to Ticket.
Implement the validation of fule type and size, and unit and e2e tests.
"

**Prompt Given to Copilot ,model - Claude 4.5:**
"Let's continue with Part B - Ticket Export & Import - 3.4 in instructions file.
Follow the instructions:
    Ticket Export & Import 
    Support bulk export and import of tickets for project migration, backups, or integrations with external 
    tools. 
    Features: 
    • Export tickets: GET /tickets/export?projectId={id} returns a CSV file with all tickets 
    for the project. Include fields: id, title, description, status, priority, type, 
    assigneeId. 
    • Import tickets: POST /tickets/import accepts a CSV file (multipart/form-data) and 
    creates tickets in bulk. The request must specify the target projectId as a form field. Returns 
    a summary: { "created": 42, "failed": 3, "errors": [...] }. 
    Constraints: 
    • The CSV format must handle commas and quotes inside field values correctly

We have the endpoins by the contract in the controller file. please implement the logic for these instructions.
Also write unit and e2e tests.
"

# Phase 4: Debugging, Code Refinement & Edge Cases

**Prompt Given to AI, model - Gemini 3.1 Pro:**
"I have run the unit and E2E tests and reviewed the requirements again. I noticed a few edge cases we missed:
1. Physical File Storage: Currently, `TicketsController.uploadAttachment` only saves metadata. I need to update it using `multer`'s `diskStorage` to save the physical file to an `/uploads` directory, and `fs.unlink` to delete it when removed.
2. Robust CSV Parsing: The current CSV import splits lines by `\n`, which breaks if a user description contains newlines inside quotes. I need a robust custom CSV lexer/parser function to fix this.
3. Global Audit Logs: Currently, Audit Logs are only triggered for Auto-Assignment. I need to inject the `AuditLogsService` into `Projects`, `Users`, and `Comments` modules to track ALL CREATE, UPDATE, and DELETE actions by passing `@Req() req.user?.id`.

Please provide the targeted fixes for these three issues."

**Prompt Given to AI, model - Gemini 3.1 Pro:**
"After injecting the AuditLogsService into the Users, Projects, and Comments services, my Unit Tests (`.spec.ts`) are failing with 'Nest can't resolve dependencies...'. 
Also, some E2E tests are hanging with 'Jest did not exit one second after the test run has completed' due to the Cron Jobs.
How do I properly mock the AuditLogsService in the testing modules using `jest.fn()`, and what
