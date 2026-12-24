import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);

// FRONTEND_URL may hold several comma-separated origins; trailing slashes are ignored.
const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

app.use(cors({
    origin: (origin, callback) => {
        callback(null, !origin || allowedOrigins.includes(origin));
    },
    credentials: true
}));

app.use(express.json({ limit: "256kb" }));
app.use(cookieParser());

// Responses contain private data (profile, chats, messages), so they must never be cached.
app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

app.get("/", (req, res) => {
    res.status(200).json({
        status: "ok",
        message: "AI Chat API is running"
    });
});

app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok", uptime: Math.round(process.uptime()) });
});

import userRouter from "./routes/user.route.js";
import chatRouter from "./routes/chat.route.js";
import messageRouter from "./routes/message.route.js";

app.use("/api/user", userRouter);
app.use("/api/chat", chatRouter);
app.use("/api/message", messageRouter);

app.use((req, res) => {
    res.status(404).json({ message: "Route not found" });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err?.type === "entity.parse.failed") {
        return res.status(400).json({ message: "Request body is not valid JSON" });
    }

    if (err?.type === "entity.too.large") {
        return res.status(413).json({ message: "Request body is too large" });
    }

    console.error("Unhandled error:", err);

    if (res.headersSent) {
        return next(err);
    }

    res.status(500).json({ message: "Internal server error" });
});

export default app;
