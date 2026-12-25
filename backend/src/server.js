
const express = require("express");
const http = require("http");
const cors = require("cors");

const config = require("./config");
const { verifyTelegramInitData } = require("./auth");
const { attachWebSocket } = require("./websocket");

const app = express();
const server = http.createServer(app);

app.disable("x-powered-by");

app.use(cors({
    origin: config.frontendOrigin,
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json({ limit: "16kb" }));

// Проверка авторизации для HTTP API
function authenticate(req, res, next) {
    try {
        const authorization = req.headers.authorization || "";

        if (!authorization.startsWith("tma ")) {
            return res.status(401).json({
                error: "Требуется авторизация Telegram"
            });
        }

        req.user = verifyTelegramInitData(
            authorization.slice(4)
        );

        next();
    } catch (error) {
        return res.status(401).json({
            error: "Ошибка авторизации"
        });
    }
}

// Проверка доступности backend
app.get("/health", (req, res) => {
    res.json({
        status: "ok",
        service: "HugPeroicx"
    });
});

// Проверка авторизованного пользователя
app.get("/api/me", authenticate, (req, res) => {
    res.json({
        authenticated: true,
        user: req.user
    });
});

// Подключение WebSocket
const wss = attachWebSocket(server);

// Запуск сервера
const PORT = config.port;

server.listen(PORT, "0.0.0.0", () => {
    console.log(`HugPeroicx backend listening on port ${PORT}`);
});

// Корректное завершение сервера
function shutdown() {
    console.log("Shutting down HugPeroicx...");

    wss.clients.forEach((client) => {
        client.close(1001, "Server shutting down");
    });

    server.close(() => {
        process.exit(0);
    });

    setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
