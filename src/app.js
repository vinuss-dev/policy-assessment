const express = require('express');
const uploadRoutes = require('./routes/uploadRoutes');
const policyRoutes = require('./routes/policyRoutes');
const cpuRoutes = require('./routes/cpuRoutes');
const messageRoutes = require('./routes/messageRoutes');

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));
app.use('/api/upload', uploadRoutes);
app.use('/api/policies', policyRoutes);
app.use('/api/cpu', cpuRoutes);
app.use('/api/messages', messageRoutes);

// error handler (multer errors, bad JSON etc.)
app.use((err, _req, res, _next) => res.status(400).json({ success: false, error: err.message }));

module.exports = app;
