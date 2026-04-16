// routes/assistant.js
const router              = require('express').Router();
const assistantController = require('../controllers/assistantController');
const { authenticate }    = require('../middleware/authMiddleware');

// Todas as rotas exigem autenticação completa (JWT válido, não mfa_pending)
router.post('/query', authenticate, assistantController.query);

module.exports = router;
