import "dotenv/config";

// Point every service at the test database and safe local settings BEFORE app modules load.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.DIRECT_URL = process.env.TEST_DATABASE_URL;
process.env.AUTH_SECRET ||= "integration-test-secret-0123456789abcdefghijkl";
process.env.AI_MODE = "demo";
process.env.AI_RATE_LIMIT_PER_MINUTE = "100";
process.env.STORAGE_DRIVER = "local";
process.env.LOCAL_STORAGE_DIR = ".data/test-uploads";
