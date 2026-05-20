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