import crypto from 'node:crypto';
import { z } from 'zod';
import User from '../models/User.js';
import LeaveRequest from '../models/LeaveRequest.js';
import ChatMessage from '../models/ChatMessage.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';
import { logActivity } from '../utils/activity.js';

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const base = {
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  department: z.string().trim().min(1, 'Department is required').max(60),
  designation: z.string().trim().max(80).default(''),
  joiningDate: dateStr.optional(),
  role: z.enum(['hr', 'employee']).default('employee'),
};
export const createEmployeeSchema = z.object({
  ...base,
  password: z.string().min(8, 'Password must be at least 8 characters').max(128).optional(),
});
export const updateEmployeeSchema = z.object({
  name: base.name.optional(),
  email: base.email.optional(),
  department: base.department.optional(),
  designation: z.string().trim().max(80).optional(),
  joiningDate: dateStr.optional(),
  role: z.enum(['hr', 'employee']).optional(),
  isActive: z.boolean().optional(),
}).refine((o) => Object.keys(o).length > 0, 'No fields to update');
export const listEmployeesSchema = z.object({
  q: z.string().trim().max(100).optional(),
  department: z.string().trim().max(60).optional(),
  role: z.enum(['hr', 'employee']).optional(),
  status: z.enum(['active', 'inactive', 'all']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const listEmployees = asyncHandler(async (req, res) => {
  const { q, department, role, status, page, limit } = req.validatedQuery;
  const filter = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { designation: rx }];
  }
  if (department) filter.department = department;
  if (role) filter.role = role;
  if (status !== 'all') filter.isActive = status === 'active';
  const [items, total, departments] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
    User.distinct('department'),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) || 1, departments: departments.sort() });
});

export const getEmployee = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('Employee not found');
  res.json({ user });
});

export const createEmployee = asyncHandler(async (req, res) => {
  const { password, joiningDate, ...rest } = req.body;
  if (await User.exists({ email: rest.email })) throw ApiError.conflict('An account with this email already exists');
  // If HR doesn't set one, generate a temporary password and return it once.
  const tempPassword = password || `Hr${crypto.randomBytes(6).toString('base64url')}1`;
  const user = await User.create({ ...rest, password: tempPassword, ...(joiningDate ? { joiningDate: new Date(joiningDate) } : {}) });
  await logActivity(req.user._id, 'employee.created', `${req.user.name} added ${user.name} (${user.department})`);
  res.status(201).json({ user, ...(password ? {} : { temporaryPassword: tempPassword }) });
});

export const updateEmployee = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('Employee not found');
  const isSelf = user._id.equals(req.user._id);
  if (isSelf && (req.body.role === 'employee' || req.body.isActive === false)) {
    throw ApiError.badRequest('You cannot remove your own HR role or deactivate yourself');
  }
  if (req.body.email && req.body.email !== user.email && (await User.exists({ email: req.body.email }))) {
    throw ApiError.conflict('An account with this email already exists');
  }
  const { joiningDate, ...rest } = req.body;
  Object.assign(user, rest);
  if (joiningDate) user.joiningDate = new Date(joiningDate);
  await user.save();
  await logActivity(req.user._id, 'employee.updated', `${req.user.name} updated ${user.name}'s profile`);
  res.json({ user });
});

// Default: soft-delete (deactivate). ?permanent=true removes the user and their data.
export const deleteEmployee = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('Employee not found');
  if (user._id.equals(req.user._id)) throw ApiError.badRequest('You cannot delete your own account');
  if (req.query.permanent === 'true') {
    await Promise.all([
      LeaveRequest.deleteMany({ employeeId: user._id }),
      ChatMessage.deleteMany({ userId: user._id }),
      user.deleteOne(),
    ]);
    await logActivity(req.user._id, 'employee.deleted', `${req.user.name} permanently deleted ${user.name}`);
    return res.json({ message: 'Employee deleted' });
  }
  user.isActive = false;
  await user.save();
  await logActivity(req.user._id, 'employee.deactivated', `${req.user.name} deactivated ${user.name}`);
  res.json({ message: 'Employee deactivated', user });
});
