
const crypto = require("crypto");
const config = require("./config");

function verifyTelegramInitData(initData) {
    if (!initData || typeof initData !== "string") {
        throw new Error("Отсутствуют данные Telegram");
    }

    if (!config.botToken || config.botToken === "PASTE_YOUR_BOT_TOKEN_HERE") {
        throw new Error("Bot Token не настроен");
    }

    const params = new URLSearchParams(initData);

    const receivedHash = params.get("hash");

    if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) {
        throw new Error("Некорректная подпись Telegram");
    }

    params.delete("hash");

    const dataCheckString = [...params.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => `${key}=${value}`)
        .join("\n");

    const secretKey = crypto
        .createHmac("sha256", "WebAppData")
        .update(config.botToken)
        .digest();

    const calculatedHash = crypto
        .createHmac("sha256", secretKey)
        .update(dataCheckString)
        .digest();

    const receivedBuffer = Buffer.from(receivedHash, "hex");

    if (
        calculatedHash.length !== receivedBuffer.length ||
        !crypto.timingSafeEqual(calculatedHash, receivedBuffer)
    ) {
        throw new Error("Не удалось подтвердить подлинность Telegram");
    }

    const authDate = Number(params.get("auth_date"));
    const now = Math.floor(Date.now() / 1000);

    if (
        !Number.isInteger(authDate) ||
        authDate > now + 30 ||
        now - authDate > 3600
    ) {
        throw new Error("Данные авторизации устарели");
    }

    let user;

    try {
        user = JSON.parse(params.get("user") || "");
    } catch {
        throw new Error("Некорректные данные пользователя");
    }

    if (!user || !Number.isSafeInteger(user.id)) {
        throw new Error("Некорректный Telegram ID");
    }

    const telegramId = String(user.id);

    if (!config.allowedTelegramIds.includes(telegramId)) {
        throw new Error("Доступ запрещён");
    }

    return {
        id: telegramId,
        firstName: user.first_name || ""
    };
}

module.exports = {
    verifyTelegramInitData
};
