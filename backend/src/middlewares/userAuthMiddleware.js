import jwt from "jsonwebtoken";
import { redisClient } from "../config/redis.js";
import {
    cookieOption,
    createToken,
    RENEW_WINDOW_SECONDS,
    SESSION_MAX_SECONDS
} from "../utils/authToken.js";

const userAuthMiddleware = async (req,res,next) => {
    try{
        const token = req.cookies?.token;

        if(!token){
            return res.status(401).json({
                message: "You need to login first"
            })
        }

        const blockedToken = await redisClient.get(
            `blocklist:${token}`
        );

        if (blockedToken) {
            return res.status(401).json({
                message: "Please login again"
            });
        }

        let payload;
        try{
            payload = jwt.verify(token,process.env.JWT_SECRET);
        }catch(err){
            return res.status(401).json({
                message: "token not valid"
            })
        }

        req.userId = payload.id;
        req.token = token;
        req.tokenPayload = payload;

        // Sliding session: renew the cookie shortly before it expires, up to a hard cap.
        try {
            const now = Math.floor(Date.now() / 1000);
            const sessionStart = Number.isFinite(payload.sst) ? payload.sst : payload.iat;
            if (
                payload.exp - now < RENEW_WINDOW_SECONDS &&
                Number.isFinite(sessionStart) &&
                now - sessionStart < SESSION_MAX_SECONDS
            ) {
                res.cookie("token", createToken(payload.email, payload.id, sessionStart), cookieOption);
            }
        } catch (renewError) {
            console.error("Session renewal failed:", renewError);
        }

        next();
    }catch(err){
        console.log(err);
        res.status(500).json({
            message: "internal server error"
        })
    }
}

export default userAuthMiddleware;
