import mongoose from "mongoose";

const connectDb = async ()=>{
    try{
        // dbName is passed as an option so connection strings that already contain
        // query parameters (for example Atlas URLs) are not corrupted.
        await mongoose.connect(process.env.MONGO_URL, {
            dbName: process.env.MONGO_DB_NAME?.trim() || "GPT",
            serverSelectionTimeoutMS: 15000
        });
        console.log("DB connection successful");
    }
    catch(err){
        console.log("DB connection failed", err);
        throw err;
    }
};

export default connectDb;
