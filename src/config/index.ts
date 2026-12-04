import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.join(process.cwd(), ".env") });

export default {
  env: process.env.NODE_ENV,
  port: Number(process.env.PORT) || 5000,
  turnstile: process.env.TURNSTILE_SECRET_KEY,
  jwt: {
    jwt_secret: process.env.JWT_SECRET,
    expires_in: process.env.JWT_EXPIRES_IN,
    refresh_token_secret: process.env.REFRESH_TOKEN_SECRET,
    refresh_token_expires_in: process.env.REFRESH_TOKEN_EXPIRES_IN,
  },
  ssl: {
    store_id: process.env.STORE_ID,
    store_passwd: process.env.STORE_PASSWORD,
    session_api: process.env.SSL_SESSION_API,
    validation_api: process.env.SSL_VALIDATION_API,
  },
  stripe: {
    secret_key: process.env.STRIPE_SECRET_KEY,
  },
  seed: {
    admin_email: process.env.SEED_ADMIN_EMAIL,
    admin_pass: process.env.SEED_ADMIN_PASSWORD,
  },
};
