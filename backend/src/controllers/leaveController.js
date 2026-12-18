import { z } from 'zod';
import LeaveRequest from '../models/LeaveRequest.js';
import User from '../models/User.js';
import { LEAVE_TYPES, LEAVE_TYPE_KEYS } from '../config/leavePolicy.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';
import { logActivity } from '../utils/activity.js';

const DAY = 86400000;
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s), 'Invalid date');

export const createLeaveSchema = z.object({
  leaveType: z.enum(LEAVE_TYPE_KEYS, { error: 'Invalid leave type' }),
  startDate: dateStr,
  endDate: dateStr,
  reason: z.string().trim().min(5, 'Reason must be at least 5 characters').max(1000),
});
export const updateStatusSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  rejectionReason: z.string().trim().max(500).optional(),
}).refine((o) => o.status !== 'rejected' || (o.rejectionReason && o.rejectionReason.length >= 3), {
  message: 'A rejection reason is required', path: ['rejectionReason'],
});
export const listLeavesSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  leaveType: z.enum(LEAVE_TYPE_KEYS).optional(),
  department: z.string().trim().max(60).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const rejectionReasonsSchema = z.object({ leaveType: z.enum(LEAVE_TYPE_KEYS).optional() });

const toUTC = (s) => new Date(`${s}T00:00:00Z`);
const todayUTC = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
const yearRange = (y) => ({ start: new Date(Date.UTC(y, 0, 1)), end: new Date(Date.UTC(y + 1, 0, 1)) });

/** Days used (approved + pending) per leave type in a calendar year. */
async function usedDays(employeeId, year) {
  const { start, end } = yearRange(year);
  const rows = await LeaveRequest.aggregate([
    { $match: { employeeId, status: { $in: ['approved', 'pending'] }, startDate: { $gte: start, $lt: end } } },
    { $group: { _id: { type: '$leaveType', status: '$status' }, days: { $sum: '$days' } } },
  ]);
  return rows;
}

export async function getBalances(employeeId, year = new Date().getFullYear()) {
  const rows = await usedDays(employeeId, year);
  return LEAVE_TYPE_KEYS.map((key) => {
    const approved = rows.find((r) => r._id.type === key && r._id.status === 'approved')?.days || 0;
    const pending = rows.find((r) => r._id.type === key && r._id.status === 'pending')?.days || 0;
    return { type: key, label: LEAVE_TYPES[key].label, allocated: LEAVE_TYPES[key].annual, used: approved, pending, remaining: LEAVE_TYPES[key].annual - approved - pending };
  });
}

export const getLeaveTypes = (_req, res) => res.json({ types: LEAVE_TYPE_KEYS.map((k) => ({ key: k, ...LEAVE_TYPES[k] })) });

export const createLeave = asyncHandler(async (req, res) => {
  const { leaveType, startDate, endDate, reason } = req.body;
  const start = toUTC(startDate);
  const end = toUTC(endDate);
  if (end < start) throw ApiError.badRequest('End date cannot be before start date');
  if (start.getTime() < todayUTC()) throw ApiError.badRequest('Start date cannot be in the past');
  if (start.getTime() > todayUTC() + 365 * DAY) throw ApiError.badRequest('Leave cannot be requested more than one year in advance');
  if (start.getUTCFullYear() !== end.getUTCFullYear()) throw ApiError.badRequest('A leave request cannot span two calendar years; split it into two requests');
  const days = Math.round((end - start) / DAY) + 1;

  const overlap = await LeaveRequest.exists({
    employeeId: req.user._id, status: { $in: ['pending', 'approved'] }, startDate: { $lte: end }, endDate: { $gte: start },
  });
  if (overlap) throw ApiError.conflict('This request overlaps with an existing pending or approved leave');

  const balance = (await getBalances(req.user._id, start.getUTCFullYear())).find((b) => b.type === leaveType);
  if (days > balance.remaining) {
    throw ApiError.badRequest(`Insufficient ${balance.label} balance: requested ${days} day(s), ${Math.max(balance.remaining, 0)} remaining`);
  }

  const leave = await LeaveRequest.create({ employeeId: req.user._id, leaveType, startDate: start, endDate: end, days, reason });
  await logActivity(req.user._id, 'leave.created', `${req.user.name} requested ${days} day(s) of ${LEAVE_TYPES[leaveType].label}`);
  res.status(201).json({ leave });
});

export const myLeaves = asyncHandler(async (req, res) => {
  const [leaves, balances] = await Promise.all([
    LeaveRequest.find({ employeeId: req.user._id }).sort({ createdAt: -1 }).populate('reviewedBy', 'name'),
    getBalances(req.user._id),
  ]);
  res.json({ leaves, balances });
});

export const listLeaves = asyncHandler(async (req, res) => {
  const { status, leaveType, department, q, page, limit } = req.validatedQuery;
  const filter = {};
  if (status) filter.status = status;
  if (leaveType) filter.leaveType = leaveType;
  if (department || q) {
    const uf = {};
    if (department) uf.department = department;
    if (q) uf.name = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.employeeId = { $in: await User.find(uf).distinct('_id') };
  }
  const [items, total] = await Promise.all([
    LeaveRequest.find(filter).sort({ status: -1, createdAt: -1 }) // 'pending' sorts first
      .skip((page - 1) * limit).limit(limit)
      .populate('employeeId', 'name email department designation')
      .populate('reviewedBy', 'name'),
    LeaveRequest.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) || 1 });
});

/** Distinct reasons HR has used before: same leave type first, then most recent. */
export const rejectionReasons = asyncHandler(async (req, res) => {
  const { leaveType } = req.validatedQuery;
  const rows = await LeaveRequest.aggregate([
    { $match: { status: 'rejected', rejectionReason: { $nin: ['', null] } } },
    { $group: { _id: '$rejectionReason', count: { $sum: 1 }, lastUsed: { $max: '$reviewedAt' }, types: { $addToSet: '$leaveType' } } },
    { $addFields: { sameType: { $in: [leaveType || '', '$types'] } } },
    { $sort: { sameType: -1, lastUsed: -1, _id: 1 } },
    { $limit: 10 },
  ]);
  res.json({ items: rows.map((r) => ({ reason: r._id, count: r.count, lastUsed: r.lastUsed })) });
});

export const updateLeaveStatus = asyncHandler(async (req, res) => {
  const leave = await LeaveRequest.findById(req.params.id).populate('employeeId', 'name');
  if (!leave) throw ApiError.notFound('Leave request not found');
  if (leave.status !== 'pending') throw ApiError.conflict(`This request has already been ${leave.status}`);
  if (leave.employeeId?._id?.equals(req.user._id)) throw ApiError.forbidden('You cannot review your own leave request');
  const { status, rejectionReason } = req.body;
  leave.status = status;
  leave.reviewedBy = req.user._id;
  leave.reviewedAt = new Date();
  leave.rejectionReason = status === 'rejected' ? rejectionReason : '';
  await leave.save();
  await leave.populate('reviewedBy', 'name');
  await logActivity(req.user._id, `leave.${status}`, `${req.user.name} ${status} ${leave.employeeId?.name || 'an employee'}'s ${LEAVE_TYPES[leave.leaveType].label}`);
  res.json({ leave });
});

// Employees can withdraw their own pending requests.
export const cancelLeave = asyncHandler(async (req, res) => {
  const leave = await LeaveRequest.findOne({ _id: req.params.id, employeeId: req.user._id });
  if (!leave) throw ApiError.notFound('Leave request not found');
  if (leave.status !== 'pending') throw ApiError.conflict('Only pending requests can be withdrawn');
  await leave.deleteOne();
  await logActivity(req.user._id, 'leave.cancelled', `${req.user.name} withdrew a ${LEAVE_TYPES[leave.leaveType].label} request`);
  res.json({ message: 'Leave request withdrawn' });
});
