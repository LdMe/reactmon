import { verifyToken } from "../utils/jwt.js";

const readUser = (req) => verifyToken(req.cookies?.token);

const isAuth = async (req, res, next) => {
    const user = await readUser(req);
    if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    req.user = user;
    next();
};

const isAdmin = async (req, res, next) => {
    const user = await readUser(req);
    if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    if (user.role !== "admin") {
        return res.status(403).json({ error: "Forbidden" });
    }
    req.user = user;
    next();
};

export {
    isAuth,
    isAdmin
};
