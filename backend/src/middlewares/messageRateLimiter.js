import { hitRateLimit } from "../utils/rateLimit.js";

// Sending a message costs AI tokens, so it has a tighter limit than ordinary requests.
const MESSAGES_PER_MINUTE = 12;

const messageRateLimiter = async (req, res, next) => {
    try {
        const { count, retryAfter } = await hitRateLimit(`rate-limit:message:${req.userId}`, 60);

        if (count > MESSAGES_PER_MINUTE) {
            res.set("Retry-After", String(retryAfter));
            return res.status(429).json({
                message: `You are sending messages too quickly. Try again after ${retryAfter} seconds.`
            });
        }

        next();
    } catch (error) {
        console.log("Message rate limiter error:", error);

        return res.status(503).json({
            message: "Rate limiting is temporarily unavailable. Please try again."
        });
    }
};

export default messageRateLimiter;
