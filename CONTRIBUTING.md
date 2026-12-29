# Contributing to AURA Commute Intelligence

First of all, thank you for considering contributing to **AURA Commute Intelligence**! Every contribution, whether it's fixing a bug, improving documentation, adding a feature, or suggesting an idea, helps make the project better.

Please read this guide before submitting your contribution.

## Table of Contents

- [Getting Started](#getting-started)
- [Contributing Through WOCS](#contributing-through-wocs)
- [Prerequisites](#prerequisites)
- [Local Development Setup](#local-development-setup)
- [Environment Variables](#environment-variables)
- [Development Guidelines](#development-guidelines)
- [Branch Naming Convention](#branch-naming-convention)
- [Commit Message Convention](#commit-message-convention)
- [Testing and Code Quality](#testing-and-code-quality)
- [Pull Request Workflow](#pull-request-workflow)
- [Pull Request Checklist](#pull-request-checklist)
- [Need Help?](#need-help)

---

## Getting Started

Before contributing, make sure you:

1. Read the project README to understand its purpose and architecture.
2. Check the existing issues to avoid duplicate work.
3. Look for issues labelled `good first issue` or other contribution-friendly labels.
4. Discuss significant changes with the maintainers before starting implementation.

## Contributing Through WOCS

This project welcomes contributions through **Winter of Code (WOCS)**.

If you are participating in WOCS:

1. Register through the official WOCS platform: https://woc.codesocial.tech
2. Join the Code Social Discord community.
3. Visit the `#find-a-project` channel to discover projects and connect with maintainers.
4. Read the project's open issues and contribution guidelines.
5. Request assignment before starting work on an issue.
6. Wait for maintainer approval and assignment before submitting a contribution.

**Important:** Please avoid working on issues already assigned to other contributors. Follow the WOCS rules and the repository's contribution process.

### AI Usage Policy

AI tools may be used as learning and development assistants. However:

- Understand every piece of code you submit.
- Review and test AI-generated suggestions.
- Do not submit blindly generated or unverified code.
- Be transparent about AI assistance when required by the project or program guidelines.

Your contribution should reflect your understanding of the changes.

## Prerequisites

Make sure you have the following installed:

- **Node.js** – Use a version compatible with the project's dependencies.
- **npm** – Comes bundled with Node.js.
- **Git** – For version control.
- **Code Editor** – VS Code or any editor of your choice.

You can verify your installations with:

```bash
node -v
npm -v
git --version
```

## Local Development Setup

Follow these steps to run the project locally.

### 1. Fork the Repository

Click the **Fork** button on the GitHub repository page to create your own copy.

### 2. Clone Your Fork

```bash
git clone https://github.com/<your-username>/Mumbai_commute-disruption.git
cd Mumbai_commute-disruption
```

### 3. Add the Upstream Repository

```bash
git remote add upstream https://github.com/CoderSoham345/Mumbai_commute-disruption.git
```

Verify your remotes:

```bash
git remote -v
```

### 4. Install Dependencies

```bash
npm install
```

### 5. Configure Environment Variables

Create a `.env` file in the project root and configure the required variables using `.env.example` as a reference.

Never commit your actual `.env` file or expose private credentials.

### 6. Start the Development Server

```bash
npm run dev
```

### 7. Build the Project

```bash
npm run build
```

If the project runs successfully and builds without errors, your local setup is ready!

## Environment Variables

Some project features may require environment variables.

- Check `.env.example` for the currently supported variables.
- Copy the example configuration into your local `.env` file.
- Replace placeholder values with valid credentials where required.
- Keep sensitive information private.
- Never commit API keys, tokens, passwords, or other secrets.

If a feature requires external credentials, ask the maintainers for clarification before proceeding.

## Development Guidelines

To keep the codebase clean and maintainable:

- Follow the existing project structure and coding style.
- Write readable, reusable, and maintainable code.
- Use meaningful variable, function, and component names.
- Avoid unnecessary dependencies.
- Handle errors and edge cases properly.
- Keep changes focused on the issue you are addressing.
- Update documentation when introducing new features or changing existing behaviour.
- Avoid unrelated changes in your pull request.

## Branch Naming Convention

Create a separate branch for every contribution.

Use the following naming conventions:

| Type | Example |
|---|---|
| Feature | `feature/add-route-search` |
| Bug Fix | `fix/api-error-handling` |
| Documentation | `docs/update-contributing` |
| Refactoring | `refactor/clean-api-logic` |
| Tests | `test/add-api-tests` |

Example:

```bash
git checkout -b docs/update-contributing
```

Avoid committing directly to the `main` branch.

## Commit Message Convention

Write clear and meaningful commit messages.

We recommend the following format:

```text
<type>: <short description>
```

Common types:

| Type | Purpose |
|---|---|
| `feat` | Adding a new feature |
| `fix` | Fixing a bug |
| `docs` | Documentation changes |
| `refactor` | Code improvements without changing behaviour |
| `test` | Adding or updating tests |
| `chore` | Maintenance tasks |

Examples:

```bash
git commit -m "docs: improve contributing guidelines"
git commit -m "fix: handle invalid route requests"
git commit -m "feat: add commute disruption alerts"
```

## Testing and Code Quality

Before submitting your pull request, run the available project checks:

```bash
npm test
npm run lint
npm run build
```

Make sure that:

- Your changes do not introduce new errors.
- Existing functionality continues to work.
- Relevant tests pass.
- No unnecessary files or debugging statements are included.

If a command fails because of an existing issue or missing configuration, mention it clearly in your pull request.

## Pull Request Workflow

Once your changes are ready:

### 1. Check Your Changes

```bash
git status
git diff
```

### 2. Stage and Commit

```bash
git add .
git commit -m "docs: improve contributing guidelines"
```

### 3. Push Your Branch

```bash
git push origin <your-branch-name>
```

### 4. Open a Pull Request

- Navigate to the original repository.
- Click **Compare & pull request**.
- Set the base branch to `main`.
- Select your contribution branch as the compare branch.
- Provide a clear title and detailed description.
- Link the related issue using `Closes #issue-number` when appropriate.

### 5. Wait for Review

- Respond to maintainer feedback.
- Make requested changes if necessary.
- Push additional commits to the same branch.
- Wait for approval and merge.

## Pull Request Checklist

Before submitting, make sure you have completed the following:

- [ ] My contribution addresses an existing issue or an approved improvement.
- [ ] I have followed the project's coding conventions.
- [ ] I have tested my changes locally.
- [ ] I have run the relevant tests and build checks.
- [ ] I have updated the documentation if necessary.
- [ ] I have not committed any secrets or unnecessary files.
- [ ] My commit messages are clear and meaningful.
- [ ] My pull request has a clear description.
- [ ] I have linked the related issue where applicable.

## Need Help?

If you have questions or need guidance:

- Open a GitHub issue for project-related questions.
- Join the Code Social Discord community.
- Visit the `#find-a-project` channel for contribution-related discussions.

Please be respectful, patient, and collaborative when interacting with maintainers and other contributors.

---

Thank you for helping improve **AURA Commute Intelligence**! Every contribution matters. Happy coding! 🚀
