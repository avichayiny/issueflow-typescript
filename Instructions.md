# System Instructions & AI Skills Applied

To ensure high-quality code generation and strict compliance with the assignment guidelines, the following system rules and architectural constraints were enforced throughout the interactions:

1. **Contract-First Enforcement:** The AI was explicitly instructed to prioritize the API contracts defined in `README.md` over generic NestJS patterns (e.g., matching custom route signatures like `POST /users/update/:userId`).
2. **Strict Encapsulation & Security:** Zero tolerance for sensitive data leakage. The AI was directed to verify that Entity definitions and interceptors/guards ensure the `password` field is never sent back over the network.
3. **Framework Best Practices:** Leveraged NestJS dependency injection context for building isolated unit test metadata blocks, using `getRepositoryToken` to introduce clean unit double mocks instead of polluting the production database container.
4. **Test-Driven Architecture:** The AI was instructed to strictly generate Jest unit and E2E tests for all new modules concurrently with the feature development. This ensured high test coverage, robust handling of Cron Jobs (Escalation), and accurate CSV parsing validations.