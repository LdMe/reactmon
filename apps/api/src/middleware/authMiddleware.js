import { verifyToken } from "../utils/jwt.js";
import dotenv from "dotenv";

dotenv.config();

const isAuth = async (req, res, next) => {
    const cookie = req.headers.cookie;
    if(!cookie){
        res.status(401).json({error:"Unauthorized: No cookie provided"});
        return;
    }
    const token = cookie.split("=")[1];
    if (!token) {
        res.status(401).json({error:"Unauthorized: No token provided"});
        return;
    }
    const decoded = await verifyToken(token);
    if (!decoded) {
        res.status(401).json({error:"Unauthorized: Invalid token"});
        return;
    }
    req.user = decoded;
    next();
}
// check if is auth and admin
const isAdmin = async (req, res, next) => {
    const cookie = req.headers.cookie;
    if(!cookie){
        res.status(401).json({error:"Unauthorized: No cookie provided"});
        return;
    }
    const token = cookie.split("=")[1];
    if (!token) {
        res.status(401).json({error:"Unauthorized: No token provided"});
        return;
    }
    const decoded = await verifyToken(token);
    if (!decoded) {
        res.status(401).json({error:"Unauthorized: Invalid token"});
        return;
    }
    if(decoded.role !== "admin"){
        res.status(401).json({error:"Unauthorized: User is not admin"});
        return;
    }
    req.user = decoded;
    next();
}

export {
    isAuth,
    isAdmin
}