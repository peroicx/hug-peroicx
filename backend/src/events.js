
const crypto = require("crypto");
const db = require("./database");
const config = require("./config");

const ACTION_TYPES = [
    "hug",
    "long_hug",
    "meow",
    "purr",
    "head_pat"
];

// Находим второго участника
function getPartnerId(userId) {
    if (!config.allowedTelegramIds.includes(userId)) {
        throw new Error("Доступ запрещён");
    }

    return config.allowedTelegramIds.find(id => id !== userId);
}

// Сохраняем действие в истории
function saveEvent(senderId, type, payload = null) {
    if (!ACTION_TYPES.includes(type)) {
        throw new Error("Неизвестный тип действия");
    }

    const recipientId = getPartnerId(senderId);

    const event = {
        id: crypto.randomUUID(),
        senderId,
        recipientId,
        type,
        payload,
        createdAt: Date.now()
    };

    db.prepare(`
        INSERT INTO events (
            id, sender_id, recipient_id, type, payload, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(
        event.id,
        event.senderId,
        event.recipientId,
        event.type,
        event.payload === null ? null : JSON.stringify(event.payload),
        event.createdAt
    );

    return event;
}

// Получаем сохранённые события участника
function getPendingEvents(userId, limit = 100) {
    getPartnerId(userId);

    const rows = db.prepare(`
        SELECT id, sender_id, recipient_id, type, payload, created_at
        FROM events
        WHERE recipient_id = ?
        ORDER BY created_at ASC
        LIMIT ?
    `).all(userId, limit);

    return rows.map(row => ({
        id: row.id,
        senderId: row.sender_id,
        recipientId: row.recipient_id,
        type: row.type,
        payload: row.payload === null ? null : JSON.parse(row.payload),
        createdAt: row.created_at
    }));
}

// Создаём сессию долгого объятия
function startHug(senderId) {
    const recipientId = getPartnerId(senderId);

    const activeSession = db.prepare(`
        SELECT id
        FROM hug_sessions
        WHERE status = 'active'
          AND (initiator_id = ? OR partner_id = ?)
        LIMIT 1
    `).get(senderId, senderId);

    if (activeSession) {
        throw new Error("Участник уже находится в активном объятии");
    }

    const session = {
        id: crypto.randomUUID(),
        initiatorId: senderId,
        partnerId: recipientId,
        startedAt: Date.now()
    };

    db.prepare(`
        INSERT INTO hug_sessions (
            id, initiator_id, partner_id, started_at, status
        )
        VALUES (?, ?, ?, ?, 'active')
    `).run(
        session.id,
        session.initiatorId,
        session.partnerId,
        session.startedAt
    );

    return session;
}

// Завершаем сессию долгого объятия
function endHug(senderId, sessionId) {
    const session = db.prepare(`
        SELECT *
        FROM hug_sessions
        WHERE id = ?
          AND status = 'active'
          AND (initiator_id = ? OR partner_id = ?)
    `).get(sessionId, senderId, senderId);

    if (!session) {
        throw new Error("Активное объятие не найдено");
    }

    const endedAt = Date.now();

    db.prepare(`
        UPDATE hug_sessions
        SET ended_at = ?, status = 'ended'
        WHERE id = ? AND status = 'active'
    `).run(endedAt, sessionId);

    return {
        id: sessionId,
        endedAt
    };
}

module.exports = {
    ACTION_TYPES,
    getPartnerId,
    saveEvent,
    getPendingEvents,
    startHug,
    endHug
};
