const userModel = require('../models/userModel');
const conversationModel = require('../models/conversationModel');
const messageModel = require('../models/messageModel');

async function searchUsers(req, res, next) {
  try {
    const q = (req.query.q || '').trim();
    const users = await userModel.searchActiveUsers(q, req.user.id);
    return res.json({ users });
  } catch (err) {
    next(err);
  }
}

async function listConversations(req, res, next) {
  try {
    const conversations = await conversationModel.listUserConversations(req.user.id);
    return res.json({ conversations });
  } catch (err) {
    next(err);
  }
}

async function startConversation(req, res, next) {
  try {
    const recipientId = parseInt(req.body.recipientId, 10);
    if (Number.isNaN(recipientId) || recipientId === req.user.id) {
      return res.status(400).json({ error: 'Valid recipientId different from current user is required' });
    }

    const recipient = await userModel.findById(recipientId);
    if (!recipient || !recipient.is_active) {
      return res.status(404).json({ error: 'Recipient user not found or inactive' });
    }

    const conversationId = await conversationModel.findOrCreateDirectConversation(
      req.user.id,
      recipientId
    );

    const conversations = await conversationModel.listUserConversations(req.user.id);
    const conversation = conversations.find((c) => c.id === conversationId);

    return res.status(200).json({ conversation });
  } catch (err) {
    next(err);
  }
}

async function getConversationMessages(req, res, next) {
  try {
    const conversationId = parseInt(req.params.conversationId, 10);
    if (Number.isNaN(conversationId)) {
      return res.status(400).json({ error: 'Invalid conversation ID' });
    }

    const isMember = await conversationModel.isMember(conversationId, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: 'You are not authorized to access this conversation' });
    }

    const messages = await messageModel.getConversationMessages(conversationId, req.query.limit);
    return res.json({ messages });
  } catch (err) {
    next(err);
  }
}

async function postConversationMessage(req, res, next) {
  try {
    const conversationId = parseInt(req.params.conversationId, 10);
    if (Number.isNaN(conversationId)) {
      return res.status(400).json({ error: 'Invalid conversation ID' });
    }

    const isMember = await conversationModel.isMember(conversationId, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: 'You are not authorized to send messages in this conversation' });
    }

    const { content, clientMessageId } = req.body;
    const { message, duplicate } = await messageModel.createMessage({
      senderId: req.user.id,
      conversationId,
      content: content.trim(),
      clientMessageId: clientMessageId || null,
    });

    const io = req.app.get('io');
    if (io && !duplicate) {
      io.to(`conversation:${conversationId}`).emit('message:new', message);
    }

    return res.status(duplicate ? 200 : 201).json({ message, duplicate });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  searchUsers,
  listConversations,
  startConversation,
  getConversationMessages,
  postConversationMessage,
};
