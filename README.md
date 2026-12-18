# PeoplePilot

An AI-powered HR platform. Employees ask an AI assistant about company policies, apply for leave and track it. HR admins manage employees, upload policy PDFs and review leave requests.

- **Frontend:** React 19, Vite, Tailwind CSS 4, React Router, Axios, Lucide, react-hot-toast
- **Backend:** Node.js 20, Express 5, Mongoose 9 (MongoDB), Zod validation, JWT and bcrypt, Multer, Helmet, rate limiting
- **AI:** Gemini (`gemini-2.5-flash` for answers, `gemini-embedding-001` for embeddings) with retrieval-augmented generation (RAG) over the uploaded PDFs. A clearly labeled **demo mode** runs without an API key.

---

## Quick start

Prerequisite: Node.js 20 or newer. MongoDB is optional in development (see below).

```bash
npm run install:all          # installs root, backend and frontend dependencies
cp .env.example backend/.env # optional: add GEMINI_API_KEY / MONGODB_URI
npm run seed                 # demo users, leave requests, 3 policy PDFs (parsed and indexed)
npm run dev                  # API on http://localhost:5050, web app on http://localhost:5173
```

Open http://localhost:5173 and sign in with a demo account (password `Password123`):

| Role     | Email               |
|----------|---------------------|
| HR Admin | `hr@acme.com`       |
| Employee | `employee@acme.com` |

10 more employees are seeded (for example `mei.lin@acme.com`), along with a second HR admin, `daniel.hr@acme.com`.

> **No MongoDB installed?** When `MONGODB_URI` is empty and `NODE_ENV` is not `production`, the backend starts an embedded MongoDB (`mongodb-memory-server`) and keeps its data in `backend/.data/db`. The first start downloads the MongoDB binary (about 100 MB). For real deployments, set `MONGODB_URI`.

> **macOS note:** port 5000 is used by AirPlay Receiver, so the API defaults to **5050**.

### Running the parts separately

```bash
cd backend  && npm run dev     # nodemon, http://localhost:5050/api
cd frontend && npm run dev     # Vite, proxies /api to :5050
```

### Production

```bash
npm run build                                   # builds frontend/dist
NODE_ENV=production MONGODB_URI=... JWT_SECRET=... GEMINI_API_KEY=... npm start
```

With `NODE_ENV=production`, Express serves `frontend/dist` and the API from one origin. Production also requires `JWT_SECRET` and `MONGODB_URI`.

---

## Environment variables (`backend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `5050` | API port |
| `NODE_ENV` | `development` | `production` turns on the strict checks and serves the built frontend |
| `MONGODB_URI` | empty | MongoDB connection string. Empty means embedded MongoDB (development only) |
| `JWT_SECRET` | dev placeholder | **Required in production.** A long random string (`openssl rand -hex 32`) |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CLIENT_ORIGIN` | `http://localhost:5173` | CORS allow-list (comma-separated) |
| `GEMINI_API_KEY` | empty | Gemini API key from https://aistudio.google.com/app/apikey. **Empty means demo mode** |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Model that writes the answers |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` | Embedding model (768-dimension output) |
| `RAG_TOP_K` | `4` | Chunks retrieved per question |
| `UPLOAD_DIR` | `uploads` | Where uploaded PDFs are stored |
| `MAX_UPLOAD_MB` | `10` | Upload size limit |

Frontend (optional, `frontend/.env`): `VITE_API_URL` (API base URL if it isn't served from `/api`) and `VITE_PROXY_TARGET` (dev proxy target).

The Gemini key is only ever read by the backend and sent in the `x-goog-api-key` header. It never reaches the browser.

---

## How the AI assistant works (RAG)

```
PDF upload ──► pdf.js text extraction ──► heading-aware chunking (≈900 chars, 150 overlap)
           ──► embeddings (Gemini, or local hashing in demo mode) ──► stored on PolicyDocument.chunks

Question ──► embed query ──► cosine similarity over all chunks (top-K, min score)
         ──► Gemini prompt: strict system rules + retrieved policy text + last 3 turns
         ──► answer with (Source: …) citation, or "not available, contact HR"
```

Code layout (`backend/src/services/`):

| Module | Role |
|---|---|
| `pdfService.js` | Text extraction with Mozilla pdf.js (rebuilds lines and paragraphs) |
| `ai/chunker.js` | Paragraph- and sentence-aware chunking that keeps headings attached |
| `ai/embeddings.js` | Embedding providers with one interface: Gemini batch embeddings, or the local demo embedder |
| `ai/vectorStore.js` | Vector search: cached cosine similarity over the stored chunks. Swap this one file for Atlas Vector Search or pgvector |
| `ai/llm.js`, `ai/geminiClient.js` | Gemini REST client (timeouts, error mapping) |
| `ai/rag.js` | The pipeline: retrieval, relevance thresholds, prompt, answer guardrails |
| `policyIngestion.js` | Extract → chunk → embed → save. Also re-embeds documents when the embedding model changes |

**Keeping answers grounded (no invented policies):**
- The system prompt tells Gemini to use only the supplied policy text and to reply `[NOT_FOUND]` otherwise. The server replaces that with a standard "not available, please contact HR" message.
- Chunks below a similarity threshold are dropped. If nothing relevant is left, Gemini is not called at all.
- Prompt-injection text inside policies or questions is explicitly ignored by the system prompt.
- Every answer stores its sources (document, chunk, score), and the UI shows them as chips.

**Demo mode** (no `GEMINI_API_KEY`): the same pipeline runs with local embeddings (feature hashing over stemmed unigrams and bigrams). Instead of an AI-written answer, it returns the most relevant sentences quoted from the policies, plus an extra term-coverage check against false positives. The chat UI shows a "Demo mode" badge and banner, and each saved message records its `mode`.

**Switching to Gemini:** add `GEMINI_API_KEY` and restart. On startup, any document embedded by a different model is re-embedded from its stored chunk text, so nothing needs re-uploading.

---

## Features

| Area | Employee | HR Admin |
|---|---|---|
| Dashboard | Leave balances, own request stats, recent requests, suggested AI questions | Employee and leave stats, monthly leave chart by status, department chart, leave-type breakdown, recent activity, recently added employees. All from MongoDB aggregations |
| AI HR Assistant | Chat with persistent history, sources, loading and error states, clear history | Same |
| Leave Management | Apply (type, dates, reason), live duration and balance, history with status and HR reason, withdraw pending requests | Review queue with status tabs, search, type and department filters, pagination, approve, or reject with a required reason. Also "My leaves" |
| Company Policies | Browse and open PDFs | Drag-and-drop PDF upload, processing status, view extracted chunks, re-process, delete |
| Employees | — | Add (temporary password generated if none given), edit, deactivate or reactivate, permanently delete, search, filter by department and status |
| Profile | Edit name, change password | Same |

**Leave validation (server side):** valid calendar dates, end date not before start, start not in the past or more than a year ahead, no spanning two calendar years, no overlap with the employee's own pending or approved leave, and enough balance (approved plus pending days against the yearly allocation). Allocations live in `backend/src/config/leavePolicy.js`.

---

## Security

- Passwords hashed with bcrypt (cost 12) and never returned (`select: false` plus a `toJSON` transform).
- JWT bearer auth. The user is reloaded on every request, so deactivation or a role change takes effect immediately.
- Role-based authorization (`authorize('hr')`). Employees can only read and withdraw their own leave requests, and only see their own chat history.
- Public sign-up always creates an **employee**. HR accounts come from the seed or from another HR admin.
- HR cannot review their own leave, remove their own HR role, or delete or deactivate themselves.
- Zod validation on every body and query. Mongo ObjectId checks. A centralized error handler that hides internals in production.
- Uploads: PDF MIME type and extension check, `%PDF-` magic-byte check, size limit, random file names on disk, files served only to signed-in users.
- Helmet headers, a CORS allow-list, a 100 KB JSON limit, rate limits on login/register (30 per 15 min) and chat (20 per min).
- Minimal personal data: name, email, department, designation, joining date and role only.

---

## API reference

Base URL: `http://localhost:5050/api`. Authenticated routes need `Authorization: Bearer <token>`. Errors look like `{ "message": "...", "details"?: [{ field, message }] }`.

### Auth
| Method | Path | Access | Body / notes |
|---|---|---|---|
| POST | `/auth/register` | public | `{ name, email, password, department?, designation? }` → `{ token, user }` (always creates an employee) |
| POST | `/auth/login` | public | `{ email, password }` → `{ token, user }` |
| GET | `/auth/me` | auth | → `{ user }` |
| PUT | `/auth/me` | auth | `{ name }` |
| PUT | `/auth/password` | auth | `{ currentPassword, newPassword }` |

### Employees (HR only)
| Method | Path | Notes |
|---|---|---|
| GET | `/employees` | Query: `q`, `department`, `role`, `status=active\|inactive\|all`, `page`, `limit` → `{ items, total, page, pages, departments }` |
| POST | `/employees` | `{ name, email, department, designation?, joiningDate?(YYYY-MM-DD), role?, password? }` → `{ user, temporaryPassword? }` |
| GET | `/employees/:id` | → `{ user }` |
| PUT | `/employees/:id` | Any of: `name, email, department, designation, joiningDate, role, isActive` |
| DELETE | `/employees/:id` | Deactivates. Add `?permanent=true` to delete the user along with their leaves and chats |

### Leaves
| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/leaves` | auth | `{ leaveType, startDate, endDate, reason }`. Types: `casual, sick, earned, maternity, paternity, unpaid` |
| GET | `/leaves/my` | auth | → `{ leaves, balances }` (own records only) |
| GET | `/leaves/types` | auth | Leave types and annual allocations |
| DELETE | `/leaves/:id` | auth | Withdraw your own **pending** request |
| GET | `/leaves` | HR | Query: `status`, `leaveType`, `department`, `q` (employee name), `page`, `limit` |
| PATCH | `/leaves/:id/status` | HR | `{ status: "approved" \| "rejected", rejectionReason }` (reason required when rejecting) |
| GET | `/leaves/rejection-reasons?leaveType=` | HR | Previously used rejection reasons (distinct, same leave type first, max 10) |
| POST | `/ai/draft` | HR | `{ type: "leave_rejection", leaveId, details?, tone?, length? }` → `{ draft: { body }, mode }`. Only suggests text; never rejects the leave. Limit: `DRAFT_RATE_LIMIT` per minute per HR user (default 20) |

### Policies
| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/policies/upload` | HR | `multipart/form-data`: `file` (PDF), `title`, `description?`. Processed synchronously → `{ policy }` with `status`, `chunkCount` |
| GET | `/policies` | auth | List (chunks and embeddings are never included) |
| GET | `/policies/:id/file` | auth | Streams the PDF |
| GET | `/policies/:id/chunks` | HR | Extracted chunk text |
| POST | `/policies/:id/reprocess` | HR | Re-extract and re-embed |
| DELETE | `/policies/:id` | HR | Deletes the record and the file, and drops it from retrieval |

### Chatbot
| Method | Path | Notes |
|---|---|---|
| POST | `/chat` | `{ message }` → `{ message: { question, answer, sources[], mode: "gemini"\|"demo", answered, createdAt } }` |
| GET | `/chat/history` | Your conversation (oldest first), `?limit=` up to 200 |
| DELETE | `/chat/history` | Clear your history |
| GET | `/chat/status` | `{ mode, model, embeddingModel, indexedChunks }` |

### Dashboards
| Method | Path | Access |
|---|---|---|
| GET | `/dashboard/hr` | HR: `stats`, `departments`, `leaveTypes`, `monthly`, `activities`, `recentEmployees` |
| GET | `/dashboard/employee` | auth: `stats`, `balances`, `recentLeaves` |
| GET | `/health` | public |

Example:

```bash
TOKEN=$(curl -s -X POST localhost:5050/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"employee@acme.com","password":"Password123"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -s -X POST localhost:5050/api/chat -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"message":"How do I apply for sick leave?"}'
```

---

## Data models

- **User:** name, email (unique), password (bcrypt), role (`hr`/`employee`), department, designation, joiningDate, isActive, timestamps
- **LeaveRequest:** employeeId, leaveType, startDate, endDate, days, reason, status (`pending`/`approved`/`rejected`), reviewedBy, reviewedAt, rejectionReason, timestamps
- **PolicyDocument:** title, description, fileName, storedName, fileSize, pageCount, uploadedBy, status (`processing`/`ready`/`failed`), error, embeddingModel, chunks `[{ index, text, embedding[] }]`, chunkCount, createdAt
- **ChatMessage:** userId, question, answer, sources, mode, answered, createdAt
- **Activity:** actor, type, message, createdAt (feeds "Recent activity")

---

## Testing

```bash
npm test     # 33 end-to-end API tests on an in-memory MongoDB (node:test + supertest)
```

The tests in `backend/tests/api.test.js` cover:
1. Registration and login: validation, duplicate emails, wrong passwords, no hash in responses, profile update and password change
2. Role permissions: employees get 403 on HR routes, and deactivated users are locked out at once
3. Leave applications: valid requests, plus rejection of reversed, past, invalid, overlapping and over-balance requests
4. HR approval and rejection: a reason is required, no re-review, only your own requests can be withdrawn
5. Policy PDF upload: non-PDF and fake-PDF files rejected, employees cannot upload
6. PDF text extraction and chunking
7. RAG retrieval: correct source cited, deleted policies no longer retrieved
8. Chatbot: demo-mode answers, "not available" fallback, per-user history. **Gemini mode is tested with a mocked API**, checking that the retrieved context and strict prompt are sent, the key goes in a header, and `[NOT_FOUND]` is handled
9. Employee management: create, search, filter, edit, deactivate, delete, self-protection
10. Dashboard statistics match direct database counts

A manual check with a real key: set `GEMINI_API_KEY`, restart, and ask the chatbot "What is the maternity leave policy?" (answered with a citation) and "What is the stock option plan?" (should reply that it isn't available and suggest contacting HR).

---

## Project structure

```
backend/
  src/
    config/        env, db (MongoDB / embedded), leave allocations
    models/        User, LeaveRequest, PolicyDocument, ChatMessage, Activity
    middleware/    auth (JWT + roles), validate (zod), upload (multer + PDF checks), error handler
    controllers/   auth, employee, leave, policy, chat, dashboard
    routes/        index.js (all REST routes)
    services/      pdfService, policyIngestion, ai/{chunker, embeddings, vectorStore, llm, geminiClient, rag}
    seed/          seed.js, sample policy text, PDF generator
    app.js, server.js
  tests/api.test.js
frontend/
  src/
    api/           axios client (token, 401 handling) and service functions
    context/       AuthContext
    components/    layout (sidebar shell), ui (Button, Card, Modal, Badge, Field, States, Charts), RichText
    hooks/         useAsync, useDebounced
    pages/         Login, Signup, HRDashboard, EmployeeDashboard, Chat, Leaves, Policies, Employees, Profile
```

## Known limitations

- **Scanned (image-only) PDFs** have no text layer and are marked "failed". OCR isn't included.
- **Vector search** is brute-force cosine similarity in the Node process. It's fine for hundreds of documents; for large corpora, swap `vectorStore.js` for MongoDB Atlas Vector Search.
- **Demo mode** quotes relevant sentences instead of writing an answer, and its keyword-style embeddings are less robust to paraphrasing than Gemini embeddings.
- **Leave days** are counted as calendar days (no weekend or holiday calendar). Balances use fixed yearly allocations, with no accrual, carry-forward or pro-rating.
- **PDF processing** runs inside the upload request. Very large documents would be better handled by a background job queue.
- **Accounts:** no email delivery (temporary passwords are shown to HR once) and no password-reset flow.
