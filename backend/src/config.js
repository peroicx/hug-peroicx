
require("dotenv").config();

const allowedTelegramIds = (process.env.ALLOWED_TELEGRAM_IDS || "")
    .split(",")
    .map(id => id.trim())
    .filter(Boolean);

const config = {
    port: Number(process.env.PORT) || 18080,

    botToken: process.env.BOT_TOKEN || "",

    allowedTelegramIds,

    frontendOrigin: process.env.FRONTEND_ORIGIN || "",

    databasePath: process.env.DB_PATH || "./data/hugperoicx.db",

    nodeEnv: process.env.NODE_ENV || "development"
};

if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error("Некорректный PORT");
}

if (allowedTelegramIds.some(id => !/^\d+$/.test(id))) {
    throw new Error("Некорректный Telegram ID");
}

if (allowedTelegramIds.length !== 2) {
    throw new Error("Нужно указать ровно два разрешённых Telegram ID");
}

module.exports = config;
