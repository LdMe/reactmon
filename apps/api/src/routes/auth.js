import authController from "../controllers/authController.js";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { isAuth } from '../middleware/authMiddleware.js';

const router = Router();

// 20 intentos cada 15 minutos por IP para login y registro
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    message: { error: "Demasiados intentos, prueba más tarde" },
});

router.post("/register", authLimiter, authController.register);
router.post("/login", authLimiter, authController.login);
router.post("/logout", isAuth, authController.logout);

export default router;
