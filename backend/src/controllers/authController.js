const bcrypt = require('bcrypt');
const userModel = require('../models/userModel');
const channelModel = require('../models/channelModel');
const { signToken } = require('../middleware/auth');

const SALT_ROUNDS = 10;

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const existing = await userModel.findByEmail(normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await userModel.createUser({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'user',
    });

    // Automatically join the General channel if it exists
    const channels = await channelModel.listChannelsForUser(user.id);
    const general = channels.find((c) => c.name === 'General');
    if (general) {
      await channelModel.joinChannel(general.id, user.id);
    }

    const token = signToken(user);
    return res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        is_active: Boolean(user.is_active),
        created_at: user.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const user = await userModel.findByEmail(normalizedEmail);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!user.is_active) {
      return res.status(403).json({ error: 'Account has been deactivated' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signToken(user);
    return res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        is_active: Boolean(user.is_active),
        created_at: user.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function logout(_req, res) {
  return res.json({ message: 'Logged out successfully' });
}

async function getProfile(req, res) {
  return res.json({
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      is_active: Boolean(req.user.is_active),
      created_at: req.user.created_at,
    },
  });
}

module.exports = {
  register,
  login,
  logout,
  getProfile,
};
