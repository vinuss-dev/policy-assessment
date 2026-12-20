const fs = require('fs');
const { processFileInWorker } = require('../services/uploadService');

exports.uploadData = async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded. Send a CSV/XLSX as form-data field "file".' });

  try {
    const summary = await processFileInWorker(req.file.path);
    res.status(200).json({ success: true, message: 'File processed by worker thread', ...summary, ok: undefined });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Upload failed', error: err.message });
  } finally {
    fs.unlink(req.file.path, () => {}); // clean up temp file
  }
};
