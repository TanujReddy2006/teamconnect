const express = require('express');
const { body } = require('express-validator');
const conversationController = require('../controllers/conversationController');
const { authenticate } = require('../middleware/auth');
const { handleValidationErrors } = require('../middleware/validate');

const router = express.Router();

router.use(authenticate);

router.get('/users/search', conversationController.searchUsers);
router.get('/', conversationController.listConversations);
router.post(
  '/',
  [
    body('recipientId').isInt({ min: 1 }).withMessage('Valid recipientId is required'),
    handleValidationErrors,
  ],
  conversationController.startConversation
);
router.get('/:conversationId/messages', conversationController.getConversationMessages);
router.post(
  '/:conversationId/messages',
  [
    body('content').trim().isLength({ min: 1, max: 2000 }).withMessage('Message content must be 1 to 2000 characters'),
    handleValidationErrors,
  ],
  conversationController.postConversationMessage
);

module.exports = router;
