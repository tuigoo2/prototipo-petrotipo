// routes/auth.js
const router         = require('express').Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/authMiddleware');

router.post('/login',       authController.login);
router.post('/mfa/verify',  authController.verifyMFA);
router.post('/logout',      authenticate, authController.logout);
router.get('/me',           authenticate, authController.getMe);

module.exports = router;
