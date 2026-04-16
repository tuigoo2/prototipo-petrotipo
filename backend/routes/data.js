// routes/data.js — API de dados protegida: NUNCA acessada diretamente pelo frontend
const router          = require('express').Router();
const dataController  = require('../controllers/dataController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

// Todos os endpoints exigem JWT válido
router.use(authenticate);

// GET /api/dados/equipamentos — todos os papéis (filtrado por nível)
router.get('/equipamentos',     dataController.getEquipamentos);

// GET /api/dados/equipamentos/:id — todos os papéis (verifica nível no controller)
router.get('/equipamentos/:id', dataController.getEquipamentoById);

// GET /api/dados/alertas — todos os papéis (filtrado por nível)
router.get('/alertas',          dataController.getAlertas);

module.exports = router;
