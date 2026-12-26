# Go Links — Short Link & Hybrid Search Platform

Go Links turns frequently used URLs into memorable short aliases (`go/github`, `go/placements`, `go/docs`) across personal and shared team namespaces, with role-based permissions and permission-scoped hybrid search.

## Features
- **Personal & Shared Namespaces:** Composite unique `(namespace_id, alias)` constraints allow different teams to use the same alias with independent destinations.
- **Role-Based Access Control (RBAC):** `owner`, `editor`, and `viewer` permissions enforced server-side on both management (`/api/links`) and redirect (`/go/...`) routes.
- **Safe `302` Redirects & Zod Validation:** Only `http://` and `https://` destinations are accepted; redirects return `302 Found` with `Cache-Control: no-store`.
- **Permission-Scoped Hybrid Search:** Combines PostgreSQL Full-Text Search with Gemini `gemini-embedding-001` + `pgvector` semantic search via Reciprocal Rank Fusion (RRF), enforcing `namespace_members` authorization inside SQL *before* retrieval.
- **Smart Assistance:** Match explanations (`matchReasons`), duplicate-link warnings before creation, personal collections, shareable tokens (`/share/[token]`), and tag suggestions from accessible links.
- **Quick Access:** Built-in `Ctrl+K` / `Cmd+K` keyboard launcher + browser search keyword setup.

## Quick Access Setup (Chrome / Edge Address Bar)
1. Open Chrome **Settings** → **Search engine** → **Manage search engines and site search**.
2. Under **Site search**, click **Add**:
   - **Name:** `Go Links`
   - **Shortcut:** `go`
   - **URL with `%s` in place of query:** `http://localhost:3000/go/%s`
3. Type `go` + `Space` + `<alias>` (for example `go notes` for your active namespace, or `go coding-club/notes` for an explicit namespace) in the address bar.
4. Or press **`Ctrl+K`** / **`Cmd+K`** anywhere inside the Go Links web app to open the keyboard-first launcher.

## Local Setup
1. Copy `.env.local` and set:
   - `DATABASE_URL` (PostgreSQL with `pgvector` enabled)
   - `GEMINI_API_KEY` (Google AI Studio API key for `gemini-embedding-001`)
2. Install dependencies & push schema:
   ```bash
   npm install
   npx drizzle-kit push
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
