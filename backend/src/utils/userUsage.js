import User from "../models/user.model.js";
import { redisClient } from "../config/redis.js";
import { TOKEN_WINDOW_SECONDS } from "../config/usage.js";

// Resets the usage window once it has expired. The reset is a single conditional update,
// so parallel requests cannot both reset (or overwrite a concurrent token increment).
export const resetUsageIfNeeded = async (user) => {
  const now = new Date();
  const resetAt = user.usage?.resetAt;

  if (!resetAt || now <= resetAt) {
    return user;
  }

  const updated = await User.findOneAndUpdate(
    { _id: user._id, "usage.resetAt": resetAt },
    {
      $set: {
        "usage.tokenUsed": 0,
        "usage.resetAt": new Date(now.getTime() + TOKEN_WINDOW_SECONDS * 1000)
      }
    },
    { returnDocument: "after" }
  ).select("-password");

  try {
    await redisClient.del(`token-usage:${user._id}`);
  } catch (error) {
    console.error("Redis token usage reset failed:", error);
  }

  // If another request already reset the window, read the fresh document instead.
  return updated ?? (await User.findById(user._id).select("-password")) ?? user;
};
