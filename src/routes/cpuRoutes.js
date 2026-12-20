const express = require('express');
const { getCpu, streamCpu, stress } = require('../controllers/cpuController');

const router = express.Router();
router.get('/', getCpu);
router.get('/stream', streamCpu);
router.post('/stress', stress);

module.exports = router;
