const channelModel = require('../models/channelModel');
const messageModel = require('../models/messageModel');

async function listChannels(req, res, next) {
  try {
    const channels = await channelModel.listChannelsForUser(req.user.id);
    return res.json({
      channels: channels.map((c) => ({
        ...c,
        is_member: Boolean(c.is_member),
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function joinChannel(req, res, next) {
  try {
    const channelId = parseInt(req.params.channelId, 10);
    if (Number.isNaN(channelId)) {
      return res.status(400).json({ error: 'Invalid channel ID' });
    }

    const channel = await channelModel.findById(channelId);
    if (!channel) {
      return res.status(404).json({ error: 'Channel not found' });
    }

    await channelModel.joinChannel(channelId, req.user.id);
    return res.json({ message: 'Joined channel successfully', channel });
  } catch (err) {
    next(err);
  }
}

async function getChannelMessages(req, res, next) {
  try {
    const channelId = parseInt(req.params.channelId, 10);
    if (Number.isNaN(channelId)) {
      return res.status(400).json({ error: 'Invalid channel ID' });
    }

    const channel = await channelModel.findById(channelId);
    if (!channel) {
      return res.status(404).json({ error: 'Channel not found' });
    }

    const isMember = await channelModel.isMember(channelId, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: 'You must join this channel before viewing messages' });
    }

    const messages = await messageModel.getChannelMessages(channelId, req.query.limit);
    return res.json({ messages });
  } catch (err) {
    next(err);
  }
}

async function postChannelMessage(req, res, next) {
  try {
    const channelId = parseInt(req.params.channelId, 10);
    if (Number.isNaN(channelId)) {
      return res.status(400).json({ error: 'Invalid channel ID' });
    }

    const channel = await channelModel.findById(channelId);
    if (!channel) {
      return res.status(404).json({ error: 'Channel not found' });
    }

    const isMember = await channelModel.isMember(channelId, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: 'You must join this channel before sending messages' });
    }

    const { content, clientMessageId } = req.body;
    const { message, duplicate } = await messageModel.createMessage({
      senderId: req.user.id,
      channelId,
      content: content.trim(),
      clientMessageId: clientMessageId || null,
    });

    const io = req.app.get('io');
    if (io && !duplicate) {
      io.to(`channel:${channelId}`).emit('message:new', message);
    }

    return res.status(duplicate ? 200 : 201).json({ message, duplicate });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listChannels,
  joinChannel,
  getChannelMessages,
  postChannelMessage,
};
