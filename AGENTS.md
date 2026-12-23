## Backend Development Rules

- Follow the installed Node.js and Express documentation.
- Use the existing project structure and conventions.
- Use ES Modules (import/export).
- Use environment variables for sensitive credentials.
- Never expose secrets or API keys.
- Implement proper error handling.
- Validate incoming request data.
- Use async/await for asynchronous operations.
- Follow REST API best practices.
- Keep code modular, reusable, and maintainable.
- Do not modify existing functionality unnecessarily.
- Check dependencies before installing new packages.
- Test API endpoints after implementation.

# PixelMart API
Stack: Express 5, JavaScript ESM, MongoDB native driver, Better Auth.
Structure: src/{config,middlewares,modules/<name>/{route,controller,service,validation}}

## Code
- Reuse existing code; check dependencies before installing.
- Validate input, central error handler, async/await.
- Response: { success, message, data, meta }
- Secrets only in .env; keep .env.example updated.

## Security
- Roles: admin, seller, buyer. Default buyer; client never sets role.
- User id and role from session only. Check ownership.
- Blocked users get 403. Public APIs return approved products only.

## Workflow (every task)
1. Read only the files needed.
2. Do only the requested task.
3. Test it. If it fails, fix before committing.
4. Check that every point in the prompt is done.
5. git add only the files you changed (never .env or node_modules).
6. git commit -m "feat(server): <short description>" (fix or docs when that fits). Do not push.
7. Reply in max 3 lines.