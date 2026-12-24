import User from "../models/user.model.js";
import Chat from "../models/chat.model.js";
import Message from "../models/message.model.js"
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { signupSchema,loginSchema } from "../validators/user.Validator.js";
import { redisClient } from "../config/redis.js";
import { createToken, cookieOption, clearCookieOption } from "../utils/authToken.js";

// Compared against when an email is unknown, so "no such user" and "wrong password"
// take about the same time and cannot be told apart by timing.
const dummyPasswordHash = bcrypt.hash("sova-timing-equaliser", 12);

const blockCurrentToken = async (req) => {
    if(!req.token || !req.tokenPayload){
        return;
    }

    const remainingTime = req.tokenPayload.exp - Math.floor(Date.now() / 1000);

    if (remainingTime > 0) {
        await redisClient.set(
            `blocklist:${req.token}`,
            "blocked",
            {EX: remainingTime}
        );
    }
};

export const signup = async (req,res) =>{
    try{
        const validation = signupSchema.safeParse(req.body);

        if(!validation.success){
            return res.status(400).json({
                message: validation.error.issues[0].message
            });
        };

        const {name,age,email,password} = validation.data;

        const isRegistered = await User.findOne({email});

        if(isRegistered){
            return res.status(409).json({
                message: "Email id already exists"
            });
        }

        const hashedPassword = await bcrypt.hash(password,12);

        const createUser = await User.create({
            name,
            age,
            email,
            password:hashedPassword
        });

        const token = createToken(email,createUser._id);

        res.cookie("token",token,cookieOption);

        res.status(201).json({
            message: "User Created Successfully",
            name,
            age,
            email
        })
    }catch(err){
        // Two simultaneous signups with the same email can both pass the check above.
        if (err?.code === 11000) {
            return res.status(409).json({
                message: "Email id already exists"
            });
        }

        console.log(err);
        res.status(500).json({
            message: "Internal Server Error"
        })
    }
};

export const login = async (req,res) =>{ 
    try{
        const validation = loginSchema.safeParse(req.body);

        if(!validation.success){
            return res.status(400).json({
                message: validation.error.issues[0].message
            })
        }

        const {email,password} = validation.data;

        const userExists = await User.findOne({email});

        if(!userExists){
            await bcrypt.compare(password, await dummyPasswordHash);
            return res.status(401).json({
                message: "Invalid credentials"
            })
        }

        const isMatch = await bcrypt.compare(password,userExists.password);

        if(!isMatch){
            return res.status(401).json({
                message: "Invalid credentials"
            })
        }

        const token = createToken(email,userExists._id);

        res.cookie("token",token,cookieOption);

        res.status(200).json({
            message: "user logged in successfully",
            name: userExists.name,
            age: userExists.age,
            email: userExists.email,
            usage: userExists.usage
        });
    }catch(err){
        console.log(err);
        res.status(500).json({
            message: "Internal server error"
        });
    }
};

export const logout = async (req,res) =>{
    // Block the token in Redis, but always clear the cookie so logging out never fails
    // just because Redis had a hiccup.
    try{
        await blockCurrentToken(req);
    }
    catch(err){
        console.error("Token blocklist failed during logout:", err);
    }

    res.clearCookie("token", clearCookieOption);

    res.status(200).json({
        message: "User Logged out successfully"
    })
};

export const profile = (req,res) =>{
    try{
        res.status(200).json({
            name:  req.user.name,
            age:   req.user.age,
            email: req.user.email,
            usage: req.user.usage
        })
    }catch(err){
        console.log(err);
        res.status(500).json({
            message: "Internal server error"
        })
    }
};

export const deleteAccount = async (req,res) =>{
    let session;
    try{
        const userId = req.user._id;

        session = await mongoose.startSession();

        await session.withTransaction(async () => {
            await Message.deleteMany({ userId }, { session });
            await Chat.deleteMany({ userId }, { session });
            const deletedUser = await User.deleteOne({ _id: userId }, { session });

            if (deletedUser.deletedCount !== 1) {
                throw new Error("User no longer exists");
            }
        });

        // Best-effort cleanup: the account is already gone, so failures here must not fail the request.
        try {
            await blockCurrentToken(req);
            await redisClient.del(`token-usage:${userId}`);
        } catch (cleanupError) {
            console.error("Cleanup after account deletion failed:", cleanupError);
        }

        res.clearCookie("token", clearCookieOption);

        res.status(200).json({
            message: "Account deleted successfully"
        });
    }catch(err){
        console.log(err);
        return res.status(500).json({
            message: "Internal server error"
        })
    }finally{
        if(session){
            try {
                await session.endSession();
            } catch (error) {
                console.error("MongoDB session cleanup failed:", error);
            }
        }
    }
};
