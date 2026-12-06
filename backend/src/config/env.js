const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const isTest = process.env.NODE_ENV === 'test';

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isTest,
  port: parseInt(process.env.PORT || '5000', 10),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  jwt: {
    secret: process.env.JWT_SECRET || (isTest ? 'test_jwt_secret_key_for_jest_only_32chars' : 'dev_insecure_change_me_in_production_32chars'),
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  },
  db: {
    host: isTest ? (process.env.TEST_DB_HOST || process.env.DB_HOST || 'localhost') : (process.env.DB_HOST || 'localhost'),
    port: parseInt(isTest ? (process.env.TEST_DB_PORT || process.env.DB_PORT || '3306') : (process.env.DB_PORT || '3306'), 10),
    database: isTest ? (process.env.TEST_DB_NAME || 'teamconnect_test') : (process.env.DB_NAME || 'teamconnect'),
    user: isTest ? (process.env.TEST_DB_USER || process.env.DB_USER || 'root') : (process.env.DB_USER || 'teamconnect_user'),
    password: isTest ? (process.env.TEST_DB_PASSWORD || process.env.DB_PASSWORD || '') : (process.env.DB_PASSWORD || ''),
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '300', 10),
  },
};

module.exports = config;
