import User from '../models/User.js';
import LeaveRequest from '../models/LeaveRequest.js';
import PolicyDocument from '../models/PolicyDocument.js';
import ChatMessage from '../models/ChatMessage.js';
import Activity from '../models/Activity.js';
import { getBalances } from './leaveController.js';
import { asyncHandler } from '../utils/ApiError.js';

export const hrDashboard = asyncHandler(async (_req, res) => {
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5, 1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const [totalEmployees, inactiveEmployees, statusCounts, byType, byDept, monthly, activities, recentEmployees, policies, chats] = await Promise.all([
    User.countDocuments({ isActive: true }),
    User.countDocuments({ isActive: false }),
    LeaveRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    LeaveRequest.aggregate([{ $group: { _id: '$leaveType', count: { $sum: 1 }, days: { $sum: '$days' } } }, { $sort: { count: -1 } }]),
    User.aggregate([{ $match: { isActive: true } }, { $group: { _id: '$department', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    LeaveRequest.aggregate([
      { $match: { createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { y: { $year: '$createdAt' }, m: { $month: '$createdAt' }, s: '$status' }, count: { $sum: 1 } } },
    ]),
    Activity.find().sort({ createdAt: -1 }).limit(10).populate('actor', 'name'),
    User.find().sort({ createdAt: -1 }).limit(5),
    PolicyDocument.countDocuments({ status: 'ready' }),
    ChatMessage.countDocuments(),
  ]);

  const count = (s) => statusCounts.find((x) => x._id === s)?.count || 0;
  const months = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(sixMonthsAgo.getFullYear(), sixMonthsAgo.getMonth() + i, 1);
    const pick = (s) => monthly.find((r) => r._id.y === d.getFullYear() && r._id.m === d.getMonth() + 1 && r._id.s === s)?.count || 0;
    months.push({ label: d.toLocaleString('en-US', { month: 'short' }), pending: pick('pending'), approved: pick('approved'), rejected: pick('rejected') });
  }

  res.json({
    stats: { totalEmployees, inactiveEmployees, pending: count('pending'), approved: count('approved'), rejected: count('rejected'), policies, chats },
    departments: byDept.map((d) => ({ name: d._id || 'Unassigned', count: d.count })),
    leaveTypes: byType.map((t) => ({ type: t._id, count: t.count, days: t.days })),
    monthly: months,
    activities,
    recentEmployees,
  });
});

export const employeeDashboard = asyncHandler(async (req, res) => {
  const id = req.user._id;
  const [balances, statusCounts, recentLeaves, policies, chats] = await Promise.all([
    getBalances(id),
    LeaveRequest.aggregate([{ $match: { employeeId: id } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    LeaveRequest.find({ employeeId: id }).sort({ createdAt: -1 }).limit(5),
    PolicyDocument.countDocuments({ status: 'ready' }),
    ChatMessage.countDocuments({ userId: id }),
  ]);
  const count = (s) => statusCounts.find((x) => x._id === s)?.count || 0;
  res.json({
    stats: { pending: count('pending'), approved: count('approved'), rejected: count('rejected'), policies, chats },
    balances,
    recentLeaves,
  });
});
