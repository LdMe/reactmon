import User from "../models/user.js";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import userController from "./userController.js";
import { startSession, endSession } from "../utils/session.js";
import { generateErrandPlan } from "../errands.js";

dotenv.config();

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const MIN_PASSWORD = 8;
const register = async (req, res) => {
    const { username, password, passwordConfirm, ironMan } = req.body;
    if (typeof username !== "string" || !USERNAME_RE.test(username)) {
        return res.status(400).json({ error: "El usuario debe tener entre 3 y 20 letras, números o _" });
    }
    if (typeof password !== "string" || password.length < MIN_PASSWORD) {
        return res.status(400).json({ error: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres` });
    }
    if (password !== passwordConfirm) {
        return res.status(401).json({ error: "Passwords do not match" });
    }
    if (await User.exists({ username })) {
        return res.status(409).json({ error: "User already exists" });
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ username, password: hashedPassword, ironMan: Boolean(ironMan), errandPlan: generateErrandPlan() });
    res.json({ username: user.username, ironMan: user.ironMan });
};

const login = async (req, res) => {
    const { username, password } = req.body;
    const user = typeof username === "string" ? await User.findOne({ username }) : null;
    // Mismo error si el usuario no existe o la contraseña es incorrecta: no se revela qué usuarios existen.
    const valid = user && typeof password === "string" && await bcrypt.compare(password, user.password);
    if (!valid) {
        return res.status(401).json({ error: "Invalid credentials" });
    }
    await startSession(res, { username: user.username, id: String(user._id), role: user.role });
    res.status(200).json({
        user: {
            username: user.username,
            id: user._id,
            role: user.role,
            maxLevel: user.maxLevel,
        },
    });
};

const logout = async (req, res) => {
    await userController.disconnectUser(req.user.username);
    endSession(res);
    res.status(200).json({ message: "Logged out" });
};

export default { register, login, logout };
