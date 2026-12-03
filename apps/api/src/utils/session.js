import { signToken } from "./jwt.js";

/**
 * Sesión deslizante: el token dura SESSION_MS desde la última vez que se renovó, y cada petición
 * autenticada lo renueva si ya tiene más de REFRESH_AFTER_MS (no en todas, para no firmar un token
 * nuevo en cada clic). Mientras se siga jugando, la sesión no caduca; tras un día sin usar la app, sí.
 */
export const SESSION_MS = 24 * 60 * 60 * 1000;
export const REFRESH_AFTER_MS = 10 * 60 * 1000;

// En local (http://localhost) una cookie `secure` + `sameSite: none` no se guarda.
export const cookieOptions = () => {
    const isProd = process.env.NODE_ENV === "production";
    return {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? "none" : "lax",
        maxAge: SESSION_MS,
    };
};

/** Firma un token nuevo para el usuario y lo deja en la cookie. */
export const startSession = async (res, { username, id, role }) => {
    const token = await signToken({ username, id, role }, `${SESSION_MS / 1000}s`);
    res.cookie("token", token, cookieOptions());
};

/** Renueva la sesión si el token (ya verificado) se firmó hace más de REFRESH_AFTER_MS. */
export const refreshSession = async (res, payload, now = Date.now()) => {
    if (payload.iat && now - payload.iat * 1000 < REFRESH_AFTER_MS) return;
    await startSession(res, payload);
};

export const endSession = (res) => {
    const { maxAge, ...options } = cookieOptions();
    res.clearCookie("token", options);
};
