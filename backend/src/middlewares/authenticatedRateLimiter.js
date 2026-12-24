import { hitRateLimit } from "../utils/rateLimit.js";

const REQUESTS_PER_MINUTE = 60;

const authenticatedRateLimiter = async (req, res, next) => {
    try {
        const userId = req.userId;

        if (!userId) {
            return res.status(401).json({
                message: "User is not authenticated"
            });
        }

        const { count, retryAfter } = await hitRateLimit(`rate-limit:user:${userId}`, 60);

        if (count > REQUESTS_PER_MINUTE) {
            res.set("Retry-After", String(retryAfter));
            return res.status(429).json({
                message: `Too many requests. Try again after ${retryAfter} seconds.`
            });
        }

        next();
    } catch (error) {
        console.log("Authenticated rate limiter error:", error);

        return res.status(503).json({
            message: "Rate limiting is temporarily unavailable. Please try again."
        });
    }
};

export default authenticatedRateLimiter;
