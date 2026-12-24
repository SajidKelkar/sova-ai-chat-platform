import { hitRateLimit } from "../utils/rateLimit.js";

const REQUESTS_PER_MINUTE = 10;

const unauthenticatedRateLimiter = async (req, res, next) => {
    try {
        const { count, retryAfter } = await hitRateLimit(`rate-limit:ip:${req.ip}`, 60);

        if (count > REQUESTS_PER_MINUTE) {
            res.set("Retry-After", String(retryAfter));
            return res.status(429).json({
                message: `Too many requests. Try again after ${retryAfter} seconds.`
            });
        }

        next();
    } catch (error) {
        console.log("Unauthenticated rate limiter error:", error);

        return res.status(503).json({
            message: "Rate limiting is temporarily unavailable. Please try again."
        });
    }
};

export default unauthenticatedRateLimiter;
