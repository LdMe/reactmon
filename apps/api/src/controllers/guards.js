import User from "../models/user.js";
import HttpError from "../utils/httpError.js";

const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);

export const getUserOr404 = async (username) => {
    const user = await User.findOne({ username });
    if (!user) throw new HttpError(404, "Usuario no encontrado");
    return user;
};

export { sameId };
