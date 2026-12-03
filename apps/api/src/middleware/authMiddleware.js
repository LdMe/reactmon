import { verifyToken } from "../utils/jwt.js";
import User from "../models/user.js";
import { refreshSession } from "../utils/session.js";

const readUser = (req) => verifyToken(req.cookies?.token);

const isAuth = async (req, res, next) => {
    const user = await readUser(req);
    if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    req.user = user;
    // Cada acción renueva la sesión: mientras se juegue, no caduca
    await refreshSession(res, user);
    next();
};

const isAdmin = async (req, res, next) => {
    const user = await readUser(req);
    if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    // El rol se comprueba también en la base de datos: si se le quita a alguien, deja de valer al momento
    const dbUser = user.role === "admin" ? await User.findOne({ username: user.username }, { role: 1 }).lean() : null;
    if (dbUser?.role !== "admin") {
        return res.status(403).json({ error: "Forbidden" });
    }
    req.user = user;
    // Cada acción renueva la sesión: mientras se juegue, no caduca
    await refreshSession(res, user);
    next();
};

export {
    isAuth,
    isAdmin
};
