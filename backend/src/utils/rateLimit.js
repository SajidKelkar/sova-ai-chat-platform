import { redisClient } from "../config/redis.js";

// Fixed-window counter. The TTL is read in the same MULTI as the increment and repaired
// if it is missing, so a crash between INCR and EXPIRE cannot leave a key that never expires
// (which would block the user or IP permanently).
export const hitRateLimit = async (key, windowSeconds) => {
    const [count, ttl] = await redisClient.multi().incr(key).ttl(key).exec();
    let retryAfter = Number(ttl);

    if (!Number.isFinite(retryAfter) || retryAfter < 0) {
        await redisClient.expire(key, windowSeconds);
        retryAfter = windowSeconds;
    }

    return { count: Number(count), retryAfter };
};
