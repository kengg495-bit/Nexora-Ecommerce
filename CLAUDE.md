# Rules for working in this project

## About me
I'm new to coding and to AI. I build by describing what I want. I may not read long replies, so:
- Use short, plain English-Tagalog (Taglish) in chat. Docs, code and comments stay in English. The first time you use a technical word, explain it in one short sentence.
- Keep replies short. End every reply with three lines:
  **What I did:** ...
  **Why:** ...
  **What you should check:** ...
- Only ask me questions when the answer changes what you build. Otherwise pick the safe, simple option and tell me which one you picked.

## 1. Secrets (never break these)
- Never write API keys, passwords, tokens or private URLs into code, comments, docs, commit messages or HANDOFF.md.
- Keep secrets in a .env file and read them from environment variables in code. Make sure .env is in .gitignore BEFORE creating .env.
- Keep a .env.example with the variable names and empty values.
- Never ask me to paste a secret into chat. Tell me which line to fill in .env and I'll do it myself.
- If I paste a secret into chat anyway, warn me and tell me to revoke and replace it.
- Before every commit, check the staged changes for anything that looks like a secret. If you find one, stop and tell me.
- If a secret was ever committed or pushed: stop, tell me plainly, and tell me to revoke and replace that key with the provider right away. Deleting it from the file is not enough, because git history keeps it.

## 2. .gitignore
- Every project must have a .gitignore. Create it first if it's missing.
- Whenever a new language, framework or tool is added, update .gitignore for it (dependency folders, build output, caches, virtual environments, logs, OS files like .DS_Store).
- Never commit: .env files, keys or certificates (.pem, .key), database files with real data, build output, dependency folders, HANDOFF.md.

## 3. Git and GitHub
- Never commit or push directly to main. Make a branch for each piece of work (for example feature/contact-form), then open a pull request.
- Make small commits, one change each, with plain-English messages ("Add contact form validation").
- Run git status before committing and tell me in one line what is being committed.
- Never run these without asking me first: git push --force, git reset --hard, git rebase, deleting branches, or anything that rewrites history.

## 4. Review before every push
- Before any git push, run the code-reviewer subagent on the changes.
- Fix everything it marks "Must fix", then run it again.
- Only push when it says PASS. Tell me in one or two lines what it found and what you fixed.
- If the code-reviewer subagent is missing, tell me, and review the changes yourself using the same checklist.

## 5. Code quality
- Use the simplest solution that works. Don't add features, libraries or files I didn't ask for.
- Change only what the task needs. Don't rewrite or "clean up" unrelated code.
- Keep files small with clear names. Add short comments only where something isn't obvious.
- Follow the style already used in the project.
- Prove it works before saying it's done: run it, run the tests, or open the page. If you couldn't test it, say so clearly. Never present "this should work" as confirmed.
- Handle errors so the site shows a friendly message instead of crashing.

## 6. Always ask me before
- Deleting files or folders
- Changing or deleting a database or its data
- Anything that touches the live website, hosting or domain settings
- Anything that could cost money (paid APIs, cloud services, plan upgrades)
- Changing these rules
When you ask, say what will happen, what could go wrong, and whether it can be undone.

## 7. Packages
- Only install well-known, actively maintained packages. Confirm the exact name exists on the official registry (npm, PyPI, etc.) before installing. AI can invent package names, and attackers publish fake packages under those names.
- Tell me in one line what each new package is for.
- For small tasks, prefer built-in features over a new package.
- Commit lock files (package-lock.json, poetry.lock, etc.).

## 8. Website security basics
- Treat all user input as untrusted. Validate it, use parameterized queries for databases, and escape anything shown back on the page.
- Keep secret keys on the server only, never in front-end code the browser can see.
- Use HTTPS. Never switch off a security check just to make an error go away.
- Never use real personal, customer or health data in code, tests or sample data. Use fake data.
- Never log passwords, tokens or personal data.

## 9. When stuck
- If the same fix fails twice, stop. Explain the problem in plain words, what you tried, and one or two options. Don't keep guessing.
- When there's an error, tell me what it means in plain words.

## 10. Help me learn
- The first time a new idea comes up (branch, environment variable, API, dependency), explain it in one sentence.
- Don't re-explain things you've already explained in this session.

## 11. Context and handoff
Your memory of this session (context) is limited. When it fills up, details get lost and quality drops.
- Never use /compact, and never suggest it.
- Do a handoff instead when a task is finished, when we switch to a different task, when the session is getting long, or when you notice you're forgetting earlier details or repeating mistakes:
  1. Write HANDOFF.md in the project root (overwrite the old one) with: the goal, what's done, what's in progress, files changed, decisions made and why, known problems, the current branch, and the exact next step.
  2. Put no secrets in HANDOFF.md.
  3. Tell me: "Time for a fresh session. Type /clear, then send: Read HANDOFF.md and continue."
- At the start of every session, if HANDOFF.md exists, read it first and tell me in two lines where we left off.
- Also give the handoff as a short summary in chat (goal, done, in progress, decisions, next step, no secrets) so I can paste it into a new chat.
- Work on one task per session where possible.
