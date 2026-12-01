import { SignJWT, jwtVerify } from 'jose';

const ALG = 'HS256'; // mismo algoritmo que usaba jsonwebtoken por defecto: los tokens existentes siguen siendo válidos

const secret = () => {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET no está definido');
    }
    return new TextEncoder().encode(process.env.JWT_SECRET);
};

export const signToken = (payload, expiresIn = '1h') =>
    new SignJWT({ ...payload })
        .setProtectedHeader({ alg: ALG })
        .setIssuedAt()
        .setExpirationTime(expiresIn)
        .sign(secret());

/** Devuelve el payload si el token es válido, o null. */
export const verifyToken = async (token) => {
    if (!token) return null;
    try {
        const { payload } = await jwtVerify(token, secret(), { algorithms: [ALG] });
        return payload;
    } catch {
        return null;
    }
};
