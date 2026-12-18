import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate, objectIdParam } from '../middleware/validate.js';
import { pdfUpload, verifyPdfMagic } from '../middleware/upload.js';
import * as auth from '../controllers/authController.js';
import * as emp from '../controllers/employeeController.js';
import * as leave from '../controllers/leaveController.js';
import * as policy from '../controllers/policyController.js';
import * as draft from '../controllers/draftController.js';
import * as chat from '../controllers/chatController.js';
import * as dash from '../controllers/dashboardController.js';
import { env } from '../config/env.js';

const router = Router();
const hrOnly = [authenticate, authorize('hr')];
const isTest = env.nodeEnv === 'test';

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: isTest ? 10000 : 30, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts, please try again later' } });
const chatLimiter = rateLimit({ windowMs: 60 * 1000, limit: isTest ? 10000 : 20, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many questions, please slow down' } });
// Keyed by user (runs after authenticate), so HR users behind one proxy don't share a limit.
const draftLimiter = rateLimit({ windowMs: 60 * 1000, limit: isTest ? 10000 : env.draftRateLimit, keyGenerator: (req) => req.user.id, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many drafts, please wait a minute' } });

router.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Auth
router.post('/auth/register', authLimiter, validate(auth.registerSchema), auth.register);
router.post('/auth/login', authLimiter, validate(auth.loginSchema), auth.login);
router.get('/auth/me', authenticate, auth.me);
router.put('/auth/me', authenticate, validate(auth.updateMeSchema), auth.updateMe);
router.put('/auth/password', authenticate, validate(auth.changePasswordSchema), auth.changePassword);

// Employees (HR only)
router.get('/employees', ...hrOnly, validate(emp.listEmployeesSchema, 'query'), emp.listEmployees);
router.post('/employees', ...hrOnly, validate(emp.createEmployeeSchema), emp.createEmployee);
router.get('/employees/:id', ...hrOnly, objectIdParam, emp.getEmployee);
router.put('/employees/:id', ...hrOnly, objectIdParam, validate(emp.updateEmployeeSchema), emp.updateEmployee);
router.delete('/employees/:id', ...hrOnly, objectIdParam, emp.deleteEmployee);

// Leaves
router.get('/leaves/types', authenticate, leave.getLeaveTypes);
router.get('/leaves/my', authenticate, leave.myLeaves);
router.post('/leaves', authenticate, validate(leave.createLeaveSchema), leave.createLeave);
router.get('/leaves', ...hrOnly, validate(leave.listLeavesSchema, 'query'), leave.listLeaves);
router.get('/leaves/rejection-reasons', ...hrOnly, validate(leave.rejectionReasonsSchema, 'query'), leave.rejectionReasons);
router.patch('/leaves/:id/status', ...hrOnly, objectIdParam, validate(leave.updateStatusSchema), leave.updateLeaveStatus);
router.delete('/leaves/:id', authenticate, objectIdParam, leave.cancelLeave);

// Policies
router.get('/policies', authenticate, policy.listPolicies);
router.post('/policies/upload', ...hrOnly, pdfUpload, verifyPdfMagic, policy.uploadPolicy);
router.get('/policies/:id/file', authenticate, objectIdParam, policy.downloadPolicy);
router.get('/policies/:id/chunks', ...hrOnly, objectIdParam, policy.getPolicyChunks);
router.post('/policies/:id/reprocess', ...hrOnly, objectIdParam, policy.reprocessPolicy);
router.delete('/policies/:id', ...hrOnly, objectIdParam, policy.deletePolicy);

// Chatbot
router.get('/chat/status', authenticate, chat.status);
router.post('/chat', authenticate, chatLimiter, validate(chat.chatSchema), chat.ask);
router.get('/chat/history', authenticate, chat.history);
router.delete('/chat/history', authenticate, chat.clearHistory);

// AI drafts (HR only)
router.post('/ai/draft', ...hrOnly, draftLimiter, validate(draft.draftSchema), draft.createDraft);

// Dashboards
router.get('/dashboard/hr', ...hrOnly, dash.hrDashboard);
router.get('/dashboard/employee', authenticate, dash.employeeDashboard);

export default router;
