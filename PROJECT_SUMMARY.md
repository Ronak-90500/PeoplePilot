# PeoplePilot: Project Summary

PeoplePilot is a full-stack web application that automates routine HR work and improves the employee experience. Employees get instant, policy-grounded answers from an AI assistant and manage their own leave. HR admins manage employees, policy documents and leave approvals from one dashboard.

## Features

### Employees
- **AI HR Assistant:** ask questions such as "How many leaves can I take?" or "What is the work-from-home policy?". Answers come only from the company's uploaded policy documents, with the source policy shown. Conversation history is saved.
- **Leave management:** apply for leave (type, dates, reason), see remaining balances, track status (Pending / Approved / Rejected) and withdraw pending requests.
- **Company policies:** browse and open the official policy PDFs.
- **Profile settings:** update name and change password.

### HR Admins
- **Dashboard:** total employees, pending, approved and rejected leaves, a monthly leave chart, a department-wise employee chart, a leave-type breakdown, recent activity and recently added employees. All statistics come from the database.
- **Leave approvals:** review requests with search and filters, then approve, or reject with a reason.
- **Employee management:** add, edit, deactivate, reactivate, delete, search and filter by department.
- **Policy management:** upload PDF policies, which are automatically processed into knowledge for the AI assistant. View, re-process or delete them.

## Technology Stack
| Layer | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS, React Router, Axios, Lucide icons |
| Backend | Node.js, Express.js, REST APIs |
| Database | MongoDB with Mongoose |
| AI | Google Gemini with Retrieval-Augmented Generation (RAG) |
| Document processing | PDF text extraction (pdf.js), text chunking, embeddings |
| Authentication | JWT, bcrypt password hashing, role-based access (HR / Employee) |

## How the AI Assistant Works (RAG)
1. HR uploads a policy PDF.
2. The text is extracted and split into small, overlapping chunks.
3. Each chunk is converted into an embedding (a numeric vector) and stored in MongoDB.
4. When an employee asks a question, the most relevant chunks are found by vector similarity.
5. Only those chunks are sent to Gemini, with strict instructions to answer from them alone.
6. If the answer isn't in the documents, the assistant says the information is not available and recommends contacting HR. It never invents policies.

Without a Gemini API key, the app runs in a clearly labeled **demo mode** that quotes the most relevant sentences directly from the policies.

## Security
- Passwords hashed with bcrypt and never returned by the API.
- JWT-protected APIs and HR-only operations.
- Employees can access only their own leave records and chat history.
- Input validation on every request, centralized error handling.
- Secure PDF uploads (type, size and content checks).
- API keys stay on the server and are never exposed to the browser.
- Rate limiting on login and chat.

## Data Models
- **User:** name, email, password, role, department, designation, joining date, active status
- **LeaveRequest:** employee, leave type, start and end date, days, reason, status, reviewer, rejection reason
- **PolicyDocument:** title, file name, uploaded by, processing status, text chunks with embeddings
- **ChatMessage:** user, question, answer, sources, timestamp
- **Activity:** recent-activity log for the HR dashboard

## Testing
33 automated end-to-end API tests cover registration and login, role permissions, leave application and validation, HR approval and rejection, PDF upload and text extraction, RAG retrieval, chatbot responses (including the "not available" fallback), employee management and dashboard statistics. The user interface was also tested in a browser for both roles, on desktop and mobile.

## Project Structure
```
backend/    Express API: config, models, middleware, controllers, routes, AI services, seed data, tests
frontend/   React app: pages, reusable UI components, API layer, auth context
README.md   Setup guide, environment variables and API documentation
```

## Running the Project
```bash
npm run install:all   # install dependencies
npm run seed          # load demo data and sample policies
npm run dev           # app at http://localhost:5173, API at http://localhost:5050
npm test              # run automated tests
```

## Known Limitations
- Scanned (image-only) PDFs aren't supported, as there's no OCR.
- Leave days are counted as calendar days, with no holiday calendar.
- No email notifications or password reset by email.
- The built-in vector search suits hundreds of documents. Larger collections would need a dedicated vector database.
