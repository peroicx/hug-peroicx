
const { WebSocketServer, WebSocket } = require("ws");

const config = require("./config");
const { verifyTelegramInitData } = require("./auth");

const {
    saveEvent,
    getPendingEvents,
    startHug,
    endHug
} = require("./events");

const connections = new Map();

function send(ws, data) {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
    }
}

function sendToPartner(userId, data) {
    const partnerId = config.allowedTelegramIds.find(
        id => id !== userId
    );

    const partner = connections.get(partnerId);

    if (partner && partner.readyState === WebSocket.OPEN) {
        send(partner, data);
        return true;
    }

    return false;
}

function handleMessage(ws, message) {
    let data;

    try {
        data = JSON.parse(message.toString());
    } catch {
        send(ws, {
            type: "error",
            error: "Некорректный формат данных"
        });
        return;
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        send(ws, {
            type: "error",
            error: "Некорректные данные события"
        });
        return;
    }

    if (data.type === "action") {
        const event = saveEvent(
            ws.user.id,
            data.action,
            data.payload ?? null
        );

        const delivered = sendToPartner(ws.user.id, {
            type: "action",
            event: {
                id: event.id,
                senderId: event.senderId,
                action: event.type,
                payload: event.payload,
                createdAt: event.createdAt
            }
        });

        send(ws, {
            type: "action_sent",
            eventId: event.id,
            delivered
        });

        return;
    }

    if (data.type === "hug_start") {
        const session = startHug(ws.user.id);

        const notification = {
            type: "hug_started",
            session
        };

        sendToPartner(ws.user.id, notification);
        send(ws, notification);

        return;
    }

    if (data.type === "hug_end") {
        if (typeof data.sessionId !== "string") {
            throw new Error("Не указан идентификатор объятия");
        }

        const result = endHug(ws.user.id, data.sessionId);

        const notification = {
            type: "hug_ended",
            sessionId: data.sessionId,
            endedAt: result.endedAt
        };

        sendToPartner(ws.user.id, notification);
        send(ws, notification);

        return;
    }

    send(ws, {
        type: "error",
        error: "Неизвестный тип события"
    });
}

function sendPendingEvents(ws) {
    const pendingEvents = getPendingEvents(ws.user.id);

    send(ws, {
        type: "pending_events",
        events: pendingEvents.map(event => ({
            id: event.id,
            senderId: event.senderId,
            action: event.type,
            payload: event.payload,
            createdAt: event.createdAt
        }))
    });
}

function attachWebSocket(server) {
    const wss = new WebSocketServer({
        noServer: true,
        maxPayload: 16 * 1024
    });

    server.on("upgrade", (request, socket, head) => {
        const pathname = new URL(
            request.url,
            "http://localhost"
        ).pathname;

        if (pathname !== "/ws") {
            socket.destroy();
            return;
        }

        wss.handleUpgrade(request, socket, head, ws => {
            wss.emit("connection", ws, request);
        });
    });

    wss.on("connection", ws => {
        let authenticated = false;

        const authTimeout = setTimeout(() => {
            if (!authenticated) {
                ws.close(4001, "Authentication timeout");
            }
        }, 10000);

        ws.on("message", message => {
            if (!authenticated) {
                try {
                    const data = JSON.parse(message.toString());

                    if (data.type !== "auth" || !data.initData) {
                        ws.close(4002, "Authentication required");
                        return;
                    }

                    const user = verifyTelegramInitData(data.initData);

                    authenticated = true;
                    ws.user = user;

                    clearTimeout(authTimeout);

                    const oldConnection = connections.get(user.id);

                    if (oldConnection && oldConnection !== ws) {
                        oldConnection.close(
                            4004,
                            "New connection established"
                        );
                    }

                    connections.set(user.id, ws);

                    send(ws, {
                        type: "authenticated",
                        user: {
                            id: user.id,
                            firstName: user.firstName
                        }
                    });

                    // Получаем действия, пропущенные во время отсутствия
                    sendPendingEvents(ws);

                } catch {
                    ws.close(4003, "Authentication failed");
                }

                return;
            }

            try {
                handleMessage(ws, message);
            } catch (error) {
                send(ws, {
                    type: "error",
                    error: error.message || "Ошибка обработки события"
                });
            }
        });

        ws.on("close", () => {
            clearTimeout(authTimeout);

            if (ws.user && connections.get(ws.user.id) === ws) {
                connections.delete(ws.user.id);
            }
        });
    });

    return wss;
}

module.exports = { attachWebSocket };
