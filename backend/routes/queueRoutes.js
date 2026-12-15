const express = require('express');
const {
  getLiveQueue,
  getQueueByDate,
  getMyQueuePosition,
} = require('../controllers/queueController');

const router = express.Router();

router.get('/live', getLiveQueue);
router.get('/my-position', getMyQueuePosition);
router.get('/:date', getQueueByDate);

module.exports = router;
