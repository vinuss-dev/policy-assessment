const { User, Policy } = require('../models'); // index.js registers ALL models (LOB, Carrier, Agent needed for populate)

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * GET /api/policies/search?username=lura
 * Finds users whose name matches (case-insensitive, partial) and returns
 * each user with all of their policies (category + carrier populated).
 */
exports.searchByUsername = async (req, res) => {
  try {
    const username = (req.query.username || '').trim();
    if (!username) {
      return res.status(400).json({ success: false, message: 'Query param "username" is required' });
    }

    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const users = await User.find({ firstName: new RegExp(escapeRegex(username), 'i') })
      .limit(limit)
      .lean();

    if (!users.length) {
      return res.status(404).json({ success: false, message: `No user found matching "${username}"` });
    }

    const policies = await Policy.find({ userId: { $in: users.map((u) => u._id) } })
      .populate('policyCategory', 'categoryName')
      .populate('company', 'companyName')
      .populate('agentId', 'agentName')
      .lean();

    const byUser = new Map();
    for (const p of policies) {
      const key = String(p.userId);
      if (!byUser.has(key)) byUser.set(key, []);
      byUser.get(key).push({
        policyNumber: p.policyNumber,
        policyStartDate: p.policyStartDate,
        policyEndDate: p.policyEndDate,
        category: p.policyCategory?.categoryName || null,
        carrier: p.company?.companyName || null,
        agent: p.agentId?.agentName || null,
      });
    }

    const results = users.map((u) => ({
      user: { _id: u._id, firstName: u.firstName, email: u.email, phone: u.phone, state: u.state },
      policyCount: (byUser.get(String(u._id)) || []).length,
      policies: byUser.get(String(u._id)) || [],
    }));

    res.json({ success: true, matchedUsers: results.length, results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

/**
 * GET /api/policies/aggregate?page=1&limit=50
 * One row per user: policy count, date range, distinct categories/carriers
 * and the list of policies. Built with a MongoDB aggregation pipeline.
 */
exports.aggregateByUser = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 500);

    const pipeline = [
      { $lookup: { from: 'lobs', localField: 'policyCategory', foreignField: '_id', as: 'lob' } },
      { $lookup: { from: 'carriers', localField: 'company', foreignField: '_id', as: 'carrier' } },
      { $unwind: { path: '$lob', preserveNullAndEmptyArrays: true } },
      { $unwind: { path: '$carrier', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$userId',
          totalPolicies: { $sum: 1 },
          earliestStartDate: { $min: '$policyStartDate' },
          latestEndDate: { $max: '$policyEndDate' },
          categories: { $addToSet: '$lob.categoryName' },
          carriers: { $addToSet: '$carrier.companyName' },
          policies: {
            $push: {
              policyNumber: '$policyNumber',
              category: '$lob.categoryName',
              carrier: '$carrier.companyName',
              startDate: '$policyStartDate',
              endDate: '$policyEndDate',
            },
          },
        },
      },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: '$user' },
      {
        $project: {
          _id: 0,
          userId: '$_id',
          userName: '$user.firstName',
          email: '$user.email',
          totalPolicies: 1,
          earliestStartDate: 1,
          latestEndDate: 1,
          categories: 1,
          carriers: 1,
          policies: 1,
        },
      },
      { $sort: { totalPolicies: -1, userName: 1 } },
      {
        $facet: {
          data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
          meta: [{ $count: 'totalUsers' }],
        },
      },
    ];

    const [out] = await Policy.aggregate(pipeline).allowDiskUse(true);
    const totalUsers = out.meta[0]?.totalUsers || 0;

    res.json({
      success: true,
      page,
      limit,
      totalUsers,
      totalPages: Math.ceil(totalUsers / limit),
      data: out.data,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
