import jwt from "jsonwebtoken";

// Access tokens are short lived, but a session is renewed while the user is active
// (see userAuthMiddleware) so people are not logged out in the middle of a chat.
export const TOKEN_TTL_SECONDS = 60 * 60;
export const RENEW_WINDOW_SECONDS = 20 * 60;
export const SESSION_MAX_SECONDS = 7 * 24 * 60 * 60;

const isProduction = process.env.NODE_ENV === "production";

export const cookieOption = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    maxAge: TOKEN_TTL_SECONDS * 1000
};

export const clearCookieOption = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax"
};

export const createToken = (email, id, sessionStart = Math.floor(Date.now() / 1000)) => {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT secret key is missing");
    }
    return jwt.sign(
        { email, id, sst: sessionStart },
        process.env.JWT_SECRET,
        { expiresIn: TOKEN_TTL_SECONDS }
    );
};
