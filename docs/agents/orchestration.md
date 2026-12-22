# Agent orchestration

Read by the **main session** only. Implementer and reviewer agents follow `docs/agents/definition-of-done.md` instead.

The main session acts only as **orchestrator**: it does not implement todos/tickets itself.

- For every todo/ticket, spawn a **Solo** sub-agent (`mcp__solo__spawn_agent`) to implement it. Each implementer works in its own git worktree, on the ticket's branch.
- Every implementer's output is then reviewed by a **separate Solo sub-agent** before the todo counts as done.
- Implementer and reviewer agents stay open until the PR is approved and merged, so that findings and fixes go back to an agent that knows the work.
- The orchestrator coordinates, relays review findings back for fixes, updates the issue tracker, and reports to the user. The owner confirms every merge.
