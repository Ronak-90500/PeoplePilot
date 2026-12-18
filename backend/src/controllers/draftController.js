import { z } from 'zod';
import LeaveRequest from '../models/LeaveRequest.js';
import { LEAVE_TYPES } from '../config/leavePolicy.js';
import { draftLeaveRejection } from '../services/ai/draftService.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';
import { logActivity } from '../utils/activity.js';

export const draftSchema = z.object({
  type: z.literal('leave_rejection', { error: 'Invalid draft type' }),
  leaveId: z.string({ error: 'leaveId is required' }).regex(/^[a-f\d]{24}$/i, 'Invalid leaveId'),
  details: z.string().trim().max(1000).default(''),
  tone: z.enum(['formal', 'friendly', 'firm']).default('formal'),
  length: z.enum(['short', 'medium']).default('short'),
});

// Only writes a suggestion. Rejecting the leave is a separate request made by HR.
export const createDraft = asyncHandler(async (req, res) => {
  const { leaveId, details, tone, length } = req.body;
  const leave = await LeaveRequest.findById(leaveId);
  if (!leave) throw ApiError.notFound('Leave request not found');
  if (leave.status !== 'pending') throw ApiError.conflict(`This request has already been ${leave.status}`);
  if (leave.employeeId.equals(req.user._id)) throw ApiError.forbidden('You cannot review your own leave request');
  const result = await draftLeaveRejection({ leave, details, tone, length });
  await logActivity(req.user._id, 'ai.draft', `${req.user.name} drafted a ${LEAVE_TYPES[leave.leaveType].label} rejection reason with AI`);
  res.json(result);
});
