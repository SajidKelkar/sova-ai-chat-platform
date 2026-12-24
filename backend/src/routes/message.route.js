import express from "express";
import { getMessage, sendMessage } from "../controllers/message.controllers.js";
import userAuthMiddleware from "../middlewares/userAuthMiddleware.js";
import authenticatedRateLimiter from "../middlewares/authenticatedRateLimiter.js";
import messageRateLimiter from "../middlewares/messageRateLimiter.js";
import tokenUsageMiddleware from "../middlewares/tokenUsageMiddleware.js";
import loadUserMiddleware from "../middlewares/loadUserMiddleware.js";

const messageRouter = express.Router();

messageRouter.use(userAuthMiddleware);
messageRouter.use(authenticatedRateLimiter);

messageRouter.get("/:chatId", loadUserMiddleware, getMessage);
messageRouter.post("/", messageRateLimiter, loadUserMiddleware, tokenUsageMiddleware, sendMessage);
messageRouter.post("/:chatId", messageRateLimiter, loadUserMiddleware, tokenUsageMiddleware, sendMessage);

export default messageRouter;
