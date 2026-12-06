const express = require('express');
const { body } = require('express-validator');
const channelController = require('../controllers/channelController');
const { authenticate } = require('../middleware/auth');
const { handleValidationErrors } = require('../middleware/validate');

const router = express.Router();

router.use(authenticate);

router.get('/', channelController.listChannels);
router.post('/:channelId/join', channelController.joinChannel);
router.get('/:channelId/messages', channelController.getChannelMessages);
router.post(
  '/:channelId/messages',
  [
    body('content').trim().isLength({ min: 1, max: 2000 }).withMessage('Message content must be 1 to 2000 characters'),
    handleValidationErrors,
  ],
  channelController.postChannelMessage
);

module.exports = router;
