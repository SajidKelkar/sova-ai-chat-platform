import Chat from "../models/chat.model.js";
import Message from "../models/message.model.js";
import User from "../models/user.model.js";
import mongoose from "mongoose";
import { generateAiResponse, describeAiError } from "../service/openRouterService.js";
import { updateSummaryIfNeeded } from "../service/summaryService.js";
import { buildMessagesForAI } from "../utils/chatContext.js";
import { redisClient } from "../config/redis.js";
import { isAllowedModel, resolveChatModel } from "../config/models.js";
import { makeTopic } from "../utils/topic.js";
import { acquireLock, releaseLock } from "../utils/chatLock.js";

// At most this many unsummarized messages are loaded for the prompt.
const MAX_HISTORY_MESSAGES = 60;
// Longer than the slowest possible AI request, so a crashed request cannot block a chat for long.
const SEND_LOCK_SECONDS = 120;

export const getMessage = async (req,res) =>{
    try{
        const{chatId} = req.params;

        if(!chatId){
            return res.status(409).json({
                message: "chatId not provided"
            })
        }

        if(!mongoose.Types.ObjectId.isValid(chatId)){
                return res.status(400).json({
                    message: "chat id not valid"
                })
            }

        const chat = await Chat.findOne({
            _id: chatId,
            userId: req.user._id
        }).select("_id").lean();

        if(!chat){
            return res.status(404).json({
                message: "chat not found"
            })
        }

        // Reading your own messages does not depend on which models are currently enabled.
        const message = await Message.find({
            chatId: chatId,
            userId: req.user._id
        }).sort({ createdAt: 1, _id: 1 }).lean();

        res.status(200).json({
            message: "Messages fetched seccessfull",
            msg: message
        })
    }catch(err){
        console.log(err);
        res.status(500).json({
            message: "Internal server error"
        })
    }
}

const handleSendMessage = async (req,res) =>{
    let chat;
    let isNewChat = false;

    try{
        const {chatId} = req.params;
        const {content, model} = req.body || {};

        const normalizedContent = typeof content === "string" ? content.trim() : "";

        if(!normalizedContent){
            return res.status(400).json({
                message: "content required"
            })
        }

        if (normalizedContent.length > 20000) {
            return res.status(413).json({
                message: "content must be 20000 characters or fewer"
            });
        }

        if(chatId){ 
            // chatId exists, chatId is provided in req.params
            if(!mongoose.Types.ObjectId.isValid(chatId)){
                return res.status(400).json({
                    message: "chat id not valid"
                })
            }

            chat = await Chat.findOne({
                _id: chatId,
                userId: req.user._id
            })

            if(!chat){
                return res.status(404).json({
                    message: "chat not found"
                })
            }
        }else{
            // new chat, no chatId is provided in req.params
            if(typeof model !== "string" || !isAllowedModel(model.trim())){
                return res.status(400).json({
                    message: "model is missing or not enabled for this application"
                })
            }

            chat = new Chat({
                userId: req.user._id,
                model: model.trim(),
                topic: makeTopic(normalizedContent)
            })

            isNewChat = true;
        }

        // A chat created with a model that is no longer enabled keeps working on the default model.
        const modelToUse = resolveChatModel(chat.model);

        let oldMessages = [];

        if (!isNewChat) {
            const totalMessages = await Message.countDocuments({
                chatId: chat._id,
                userId: req.user._id
            });

            const startIndex = Math.max(
                chat.summarizedTillMessageNumber,
                totalMessages - MAX_HISTORY_MESSAGES
            );

            oldMessages = await Message.find({
                chatId: chat._id,
                userId: req.user._id
            })
              .sort({ createdAt: 1, _id: 1 })
              .skip(startIndex)
              .select("role content")
              .lean();
        }

        const messagesForAI = buildMessagesForAI({
            chat,
            oldMessages,
            currentMessage: normalizedContent,
        });

        let aiResponse;

        try {
            aiResponse = await generateAiResponse({
                model: modelToUse,
                messages: messagesForAI,
            });
        } catch (error) {
            console.error(
                "AI response generation failed:",
                error instanceof Error ? `${error.name}: ${error.message}` : "Unknown OpenRouter error"
            );

            const { status, message } = describeAiError(error);

            return res.status(status).json({ message });
        }

        const { aiReply, usage } = aiResponse;

        const session = await mongoose.startSession();
        let committedResult;

        try {
            committedResult = await session.withTransaction(async () => {
                if (isNewChat) {
                    await chat.save({ session });
                }

                const [userMessage, assistantMessage] = await Message.create([
                    {
                        userId: req.user._id,
                        chatId: chat._id,
                        role: "user",
                        content: normalizedContent
                    },
                    {
                        userId: req.user._id,
                        chatId: chat._id,
                        role: "assistant",
                        content: aiReply,
                        usage
                    }
                ],{ session, ordered: true });

                const chatUpdate = {
                    $inc: {
                        messageCount: 2,
                        "usage.promptTokens": usage.promptTokens,
                        "usage.completionTokens": usage.completionTokens,
                        "usage.totalTokens": usage.totalTokens
                    }
                };

                // The chat keeps the model it was created with (for example the "openrouter/free"
                // router) instead of being pinned to whichever model happened to answer.
                const chatSet = {};

                if (modelToUse !== chat.model) {
                    chatSet.model = modelToUse;
                }

                if (chat.topic === "New Chat") {
                    chatSet.topic = makeTopic(normalizedContent);
                }

                if (Object.keys(chatSet).length > 0) {
                    chatUpdate.$set = chatSet;
                }

                const chatResult = await Chat.updateOne(
                    { _id: chat._id, userId: req.user._id },
                    chatUpdate,
                    { session }
                );

                if (chatResult.matchedCount !== 1) {
                    throw new Error("Chat no longer exists");
                }

                const updatedUser = await User.findByIdAndUpdate(
                    req.user._id,
                    {
                        $inc: {
                            "usage.tokenUsed": usage.totalTokens,
                            "usage.totalTokenUsed": usage.totalTokens
                        }
                    },
                    { returnDocument: "after", session }
                );

                if (!updatedUser) {
                    throw new Error("User no longer exists");
                }

                return {
                    userMessage,
                    assistantMessage,
                    tokenUsed: updatedUser.usage.tokenUsed
                };
            });
        } finally {
            try {
                await session.endSession();
            } catch (error) {
                console.error("MongoDB session cleanup failed:", error);
            }
        }

        let tokenUsed = committedResult.tokenUsed;

        try {
            tokenUsed = await redisClient.incrBy(
                req.tokenUsageKey,
                usage.totalTokens
            );
        } catch (error) {
            console.error("Redis token usage update failed after message commit:", error);
        }

        res.status(201).json({
            message: "Message sent successfully",
            chatId: chat._id,
            reply: aiReply,
            usage,
            tokenUsed,
            tokenLimit: req.user.usage.tokenLimit,
            userMessage: committedResult.userMessage,
            assistantMessage: committedResult.assistantMessage
        })

        updateSummaryIfNeeded(chat._id).catch((error) => {
            console.log("Summary update error:", error);
        });
    }catch(err){
        console.log(err);

        if (!res.headersSent) {
            res.status(500).json({
                message: "Internal server error"
            })
        }
    }
}

// Only one reply per chat (or one new chat per user) is generated at a time. A second request
// from another tab or a double click would otherwise interleave messages and summaries.
export const sendMessage = async (req,res) =>{
    const { chatId } = req.params;
    let lockKey = null;

    if (!chatId) {
        lockKey = `chat-lock:new:${req.user._id}`;
    } else if (mongoose.Types.ObjectId.isValid(chatId)) {
        lockKey = `chat-lock:${chatId}`;
    }

    let lockToken = null;

    if (lockKey) {
        lockToken = await acquireLock(lockKey, SEND_LOCK_SECONDS);

        if (!lockToken) {
            return res.status(409).json({
                message: "Sova is still replying to your previous message. Please wait a moment."
            });
        }
    }

    try {
        await handleSendMessage(req,res);
    } finally {
        if (lockKey) {
            await releaseLock(lockKey, lockToken);
        }
    }
}
