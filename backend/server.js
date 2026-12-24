import "dotenv/config";
import mongoose from "mongoose";
import app from "./src/app.js";
import connectDb from "./src/config/db.js";
import { connectRedis, redisClient } from "./src/config/redis.js";

const REQUIRED_ENV = ["MONGO_URL", "JWT_SECRET", "REDIS_URL", "OPENROUTER_API_KEY"];

const startServer = async ()=>{
    try{
        const missing = REQUIRED_ENV.filter((name) => !process.env[name]?.trim());

        if (missing.length > 0) {
            throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
        }

        await connectDb();
        await connectRedis();

        const PORT = process.env.PORT || 3000;

        const server = app.listen(PORT, () => {
            console.log(`Server is listening on port ${PORT}`);
        });

        // Hosting proxies (Render, AWS) keep connections open for a while. Node's default
        // keep-alive timeout is shorter and causes random 502s when it closes first.
        server.keepAliveTimeout = 65_000;
        server.headersTimeout = 66_000;

        let shuttingDown = false;

        const shutdown = (signal) => {
            if (shuttingDown) return;
            shuttingDown = true;
            console.log(`${signal} received, shutting down`);

            // Force exit if open requests do not finish in time.
            setTimeout(() => process.exit(1), 15_000).unref();

            server.close(async () => {
                try {
                    await mongoose.connection.close();
                    await redisClient.quit();
                } catch (error) {
                    console.error("Error during shutdown:", error);
                }
                process.exit(0);
            });

            server.closeIdleConnections?.();
        };

        process.on("SIGTERM", () => shutdown("SIGTERM"));
        process.on("SIGINT", () => shutdown("SIGINT"));
    }
    catch(err){
        console.error("Server startup failed:", err);
        // Exit explicitly: an open MongoDB connection would otherwise keep a half-started server alive.
        process.exit(1);
    }
};

process.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason);
});

startServer();
