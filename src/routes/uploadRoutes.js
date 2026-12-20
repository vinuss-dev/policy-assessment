const path = require('path');
const express = require('express');
const multer = require('multer');
const { uploadData } = require('../controllers/uploadController');

const upload = multer({
  dest: path.join(__dirname, '../../uploads'),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['.csv', '.xlsx', '.xls'].includes(path.extname(file.originalname).toLowerCase());
    cb(ok ? null : new Error('Only .csv, .xlsx or .xls files are allowed'), ok);
  },
});

const router = express.Router();
// multer needs the original extension to be known to the worker -> rename after upload
router.post('/', upload.single('file'), (req, _res, next) => {
  if (req.file) {
    const fs = require('fs');
    const withExt = req.file.path + path.extname(req.file.originalname).toLowerCase();
    fs.renameSync(req.file.path, withExt);
    req.file.path = withExt;
  }
  next();
}, uploadData);

module.exports = router;
