const userModel = require('../models/userModel');
const channelModel = require('../models/channelModel');

async function listUsers(_req, res, next) {
  try {
    const users = await userModel.listAllUsers();
    return res.json({
      users: users.map((u) => ({
        ...u,
        is_active: Boolean(u.is_active),
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function listChannels(_req, res, next) {
  try {
    const channels = await channelModel.listAllChannelsWithStats();
    return res.json({ channels });
  } catch (err) {
    next(err);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    const targetUserId = parseInt(req.params.userId, 10);
    if (Number.isNaN(targetUserId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    if (targetUserId === req.user.id) {
      return res.status(400).json({ error: 'Admin cannot deactivate their own account' });
    }

    const existing = await userModel.findById(targetUserId);
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isActive = req.body.isActive !== undefined ? Boolean(req.body.isActive) : false;
    const updated = await userModel.setUserActiveStatus(targetUserId, isActive);

    return res.json({
      message: `User ${updated.is_active ? 'activated' : 'deactivated'} successfully`,
      user: {
        ...updated,
        is_active: Boolean(updated.is_active),
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listUsers,
  listChannels,
  updateUserStatus,
};
