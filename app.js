let currentLanguage = "ru";
let soundEnabled = true;
let audioContext = null;

// =========================
// TELEGRAM MINI APP
// =========================

const telegram = window.Telegram?.WebApp || null;

if (telegram) {
    telegram.ready();
    telegram.expand();
}

const telegramInitData = telegram?.initData || "";
const isTelegramApp = Boolean(telegramInitData);

// =========================
// BACKEND CONNECTION
// =========================

const BACKEND_WS_URL = "wss://lung-texture-portraits-lane.trycloudflare.com/ws";

let backendSocket = null;
let backendAuthenticated = false;

const CLIENT_TO_SERVER_ACTION = {
    hug: "hug",
    meow: "meow",
    purr: "purr",
    pet: "head_pat"
};

const SERVER_TO_CLIENT_ACTION = {
    hug: "hug",
    meow: "meow",
    purr: "purr",
    head_pat: "pet"
};

function connectBackend() {

    if (!isTelegramApp) {
        console.info("Ожидается запуск через Telegram Mini App");
        return;
    }

    if (
        backendSocket &&
        (
            backendSocket.readyState === WebSocket.OPEN ||
            backendSocket.readyState === WebSocket.CONNECTING
        )
    ) {
        return;
    }

    backendSocket = new WebSocket(BACKEND_WS_URL);

    backendSocket.addEventListener("open", () => {

        backendSocket.send(JSON.stringify({
            type: "auth",
            initData: telegramInitData
        }));

    });

    backendSocket.addEventListener("message", event => {

        let data;

        try {
            data = JSON.parse(event.data);
        } catch {
            console.error("Получено некорректное сообщение сервера");
            return;
        }

        if (data.type === "authenticated") {

            backendAuthenticated = true;

            console.info("Telegram-авторизация успешна");

            return;
        }

        if (data.type === "error") {
            console.error("Ошибка backend:", data.error);
            return;
        }

        if (data.type === "action") {

            const ev = data.event;

            if (ev && ev.action) {
                handleIncomingAction(ev.action);
            }

            return;
        }

        if (data.type === "pending_events") {

            if (Array.isArray(data.events)) {
                data.events.forEach(ev => {
                    if (ev && ev.action) {
                        handleIncomingAction(ev.action);
                    }
                });
            }

            return;
        }

        if (data.type === "action_sent") {

            console.info(
                "Действие отправлено. Доставлено:",
                data.delivered
            );

            return;
        }

    });

    backendSocket.addEventListener("close", () => {

        backendAuthenticated = false;

        console.warn("Соединение с backend закрыто");

    });

    backendSocket.addEventListener("error", error => {

        console.error("Ошибка соединения с backend", error);

    });
}

function sendActionToBackend(action) {

    if (
        !backendSocket ||
        backendSocket.readyState !== WebSocket.OPEN ||
        !backendAuthenticated
    ) {
        console.warn("Backend не подключён, действие не отправлено:", action);
        return false;
    }

    const serverAction = CLIENT_TO_SERVER_ACTION[action];

    if (!serverAction) {
        console.warn("Неизвестное действие для сервера:", action);
        return false;
    }

    backendSocket.send(JSON.stringify({
        type: "action",
        action: serverAction,
        payload: null
    }));

    return true;
}

function handleIncomingAction(serverAction) {

    const clientAction = SERVER_TO_CLIENT_ACTION[serverAction];

    if (!clientAction) {
        console.warn("Неизвестное действие от сервера:", serverAction);
        return;
    }

    showEffect(clientAction);
    playActionSound(clientAction);

    statusElement.textContent =
        translations[currentLanguage].actions[clientAction] +
        " — " +
        translations[currentLanguage].completed;

}

const pendingActions = new Set();

const CUDDLE_DURATION = 30;
const CUDDLE_COOLDOWN = 5 * 60 * 1000;

let holding = false;
let cuddling = false;
let holdTimeout = null;
let cuddleInterval = null;
let cuddleEnd = 0;
let cooldownEnd = 0;

try {
    cooldownEnd = Number(
        localStorage.getItem("cuddleCooldown") || 0
    );
} catch (error) {
    console.warn("Хранилище недоступно");
}

const translations = {

    ru: {
        title: "Обними меня",
        subtitle: "Немного тепла на расстоянии",

        send: "Нажми, чтобы отправить",
        waiting: "Ожидаем ответа...",
        reply: "Нажми, чтобы ответить",
        completed: "Действие принято",

        hold: "Удерживай, чтобы обняться",
        searching: "Ожидаем второго человека...",
        hugging: "Обнимаемся",
        cooldown: "Отдыхаем после объятий",

        soundOn: "Звук: вкл.",
        soundOff: "Звук: выкл.",

        local: "Локальный режим — тестирование действий",

        actions: {
            hug: "Обнять",
            cuddle: "Обниматься",
            meow: "Мяукнуть",
            purr: "Мурчать",
            pet: "Погладить по голове"
        }
    },

    zh: {
        title: "抱抱我",
        subtitle: "跨越距离的温暖",

        send: "点击发送",
        waiting: "等待回应...",
        reply: "点击回应",
        completed: "已回应",

        hold: "长按拥抱",
        searching: "等待对方...",
        hugging: "拥抱中",
        cooldown: "拥抱后休息",

        soundOn: "声音：开",
        soundOff: "声音：关",

        local: "本地模式 — 测试互动",

        actions: {
            hug: "拥抱",
            cuddle: "抱抱不放",
            meow: "喵喵叫",
            purr: "呼噜呼噜",
            pet: "摸摸头"
        }
    },

    code: {
        title: "Hug.exe",
        subtitle: "Connection: warm",

        send: "await action.send()",
        waiting: "await response...",
        reply: "response.accept()",
        completed: "Action completed",

        hold: "holdToCuddle()",
        searching: "await partner...",
        hugging: "cuddle.active",
        cooldown: "cooldown.active",

        soundOn: "Sound: ON",
        soundOff: "Sound: OFF",

        local: "Local mode — action testing",

        actions: {
            hug: "hug()",
            cuddle: "cuddle()",
            meow: "meow()",
            purr: "purr()",
            pet: "petHead()"
        }
    }
};


/* =========================
   КАРТИНКИ
========================= */

const effects = {
    hug: "images/hug.png",
    cuddle: "images/hug-long.png",
    meow: "images/meow.png",
    purr: "images/mrr.png",
    pet: "images/tap.png"
};


/* =========================
   ЭЛЕМЕНТЫ СТРАНИЦЫ
========================= */

const actionButtons =
    document.querySelectorAll("[data-action]");

const languageButtons =
    document.querySelectorAll("[data-lang]");

const statusElement =
    document.getElementById("status");

const soundButton =
    document.getElementById("sound-toggle");

const cuddleButton =
    document.querySelector('[data-action="cuddle"]');


/* =========================
   ФОРМАТИРОВАНИЕ ТАЙМЕРА
========================= */

function formatTime(seconds) {

    const minutes = Math.floor(seconds / 60);

    const remainder = seconds % 60;

    return (
        String(minutes).padStart(2, "0") +
        ":" +
        String(remainder).padStart(2, "0")
    );
}


/* =========================
   ПЕРЕКЛЮЧЕНИЕ ЯЗЫКОВ
========================= */

function updateLanguage() {

    const t = translations[currentLanguage];

    document.body.classList.remove("zh", "code");

    if (currentLanguage !== "ru") {
        document.body.classList.add(currentLanguage);
    }

    document.documentElement.lang =
        currentLanguage === "zh" ? "zh" : "ru";

    document.getElementById("app-title")
        .textContent = t.title;

    document.getElementById("subtitle")
        .textContent = t.subtitle;

    languageButtons.forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.lang === currentLanguage
        );

    });

    actionButtons.forEach(button => {

        const action = button.dataset.action;

        button.querySelector(".action-name")
            .textContent = t.actions[action];

        if (action === "cuddle") {
            return;
        }

        button.querySelector(".action-status")
            .textContent = pendingActions.has(action)
                ? t.reply
                : t.send;

    });

    updateSoundButton();
    updateCuddleButton();

    statusElement.textContent = "";
}

languageButtons.forEach(button => {

    button.addEventListener("click", () => {

        currentLanguage = button.dataset.lang;

        updateLanguage();

    });

});


/* =========================
   УПРАВЛЕНИЕ ЗВУКОМ
========================= */

function updateSoundButton() {

    const t = translations[currentLanguage];

    soundButton.textContent = soundEnabled
        ? t.soundOn
        : t.soundOff;
}

soundButton.addEventListener("click", () => {

    soundEnabled = !soundEnabled;

    updateSoundButton();

});


/* =========================
   ВИЗУАЛЬНЫЕ ЭФФЕКТЫ
========================= */

function showEffect(action) {

    const container =
        document.getElementById("effect");

    if (!effects[action]) return;

    container.innerHTML = "";

    const image = document.createElement("img");

    image.src = effects[action];
    image.className = "effect-image";
    image.alt = "";

    container.appendChild(image);

    image.addEventListener("animationend", () => {
        image.remove();
    });
}


/* =========================
   ГЕНЕРАЦИЯ ЗВУКОВ
========================= */

function getAudioContext() {

    if (!audioContext) {

        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) return null;

        audioContext = new AudioContextClass();

    }

    if (audioContext.state === "suspended") {
        audioContext.resume().catch(() => {});
    }

    return audioContext;
}

function playTone(
    frequency,
    duration,
    delay = 0,
    type = "sine",
    volume = 0.12
) {

    const ctx = getAudioContext();

    if (!ctx) return;

    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    const start = ctx.currentTime + delay;

    oscillator.type = type;

    oscillator.frequency.setValueAtTime(
        frequency,
        start
    );

    gain.gain.setValueAtTime(0, start);

    gain.gain.linearRampToValueAtTime(
        volume,
        start + 0.03
    );

    gain.gain.exponentialRampToValueAtTime(
        0.001,
        start + duration
    );

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start(start);
    oscillator.stop(start + duration);

}


/* =========================
   ЗВУК ОБЪЯТИЯ
========================= */

function playHugSound() {

    playTone(440, 0.35, 0);
    playTone(554, 0.35, 0.15);
    playTone(659, 0.5, 0.3);

}


/* =========================
   ЗВУК МЯУКАНЬЯ
========================= */

function playMeowSound() {

    const ctx = getAudioContext();

    if (!ctx) return;

    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    const now = ctx.currentTime;

    oscillator.type = "triangle";

    oscillator.frequency.setValueAtTime(400, now);

    oscillator.frequency.linearRampToValueAtTime(
        850,
        now + 0.15
    );

    oscillator.frequency.exponentialRampToValueAtTime(
        350,
        now + 0.55
    );

    gain.gain.setValueAtTime(0, now);

    gain.gain.linearRampToValueAtTime(
        0.16,
        now + 0.08
    );

    gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + 0.6
    );

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start(now);
    oscillator.stop(now + 0.6);

}


/* =========================
   ЗВУК МУРЧАНИЯ
========================= */

function playPurrSound() {

    for (let i = 0; i < 16; i++) {

        playTone(
            65,
            0.12,
            i * 0.075,
            "triangle",
            0.08
        );

    }

}


/* =========================
   ЗВУК ПОГЛАЖИВАНИЯ
========================= */

function playPetSound() {

    playTone(520, 0.3, 0);
    playTone(620, 0.4, 0.15);

}


/* =========================
   ВЫБОР ЗВУКА
========================= */

function playActionSound(action) {

    if (!soundEnabled) return;

    switch (action) {

        case "hug":
        case "cuddle":
            playHugSound();
            break;

        case "meow":
            playMeowSound();
            break;

        case "purr":
            playPurrSound();
            break;

        case "pet":
            playPetSound();
            break;

    }

}


/* =========================
   ВИБРАЦИЯ
========================= */

function startVibration() {

    if (navigator.vibrate) {

        navigator.vibrate([
            250, 150,
            250, 150,
            250, 150,
            250, 150,
            250, 150
        ]);

    }

}

function stopVibration() {

    if (navigator.vibrate) {
        navigator.vibrate(0);
    }

}


/* =========================
   ОБЫЧНЫЕ ДЕЙСТВИЯ
========================= */

function handleAction(button) {

    const action = button.dataset.action;

    if (action === "cuddle") return;

    const t = translations[currentLanguage];

    const buttonStatus =
        button.querySelector(".action-status");

    showEffect(action);

    playActionSound(action);

    sendActionToBackend(action);

    if (pendingActions.has(action)) {

        pendingActions.delete(action);

        button.classList.remove("waiting");
        button.classList.add("completed");

        buttonStatus.textContent = t.completed;

        statusElement.textContent =
            t.actions[action] + " — " + t.completed;

        setTimeout(() => {

            button.classList.remove("completed");

            if (!pendingActions.has(action)) {

                buttonStatus.textContent =
                    translations[currentLanguage].send;

            }

        }, 2000);

    } else {

        pendingActions.add(action);

        button.classList.remove("completed");
        button.classList.add("waiting");

        buttonStatus.textContent = t.reply;

        statusElement.textContent =
            t.actions[action] + " — " + t.waiting;

    }

}


/* =========================
   ДЛИТЕЛЬНЫЕ ОБЪЯТИЯ
========================= */

function updateCuddleButton() {

    if (!cuddleButton) return;

    const t = translations[currentLanguage];

    const label =
        cuddleButton.querySelector(".action-status");

    const now = Date.now();

    if (cuddling) {

        const remaining = Math.max(
            0,
            Math.ceil((cuddleEnd - now) / 1000)
        );

        label.textContent =
            t.hugging + " · " + formatTime(remaining);

        cuddleButton.disabled = false;

        cuddleButton.classList.add("holding");

        return;
    }

    if (cooldownEnd > now) {

        const remaining = Math.ceil(
            (cooldownEnd - now) / 1000
        );

        cuddleButton.disabled = true;

        cuddleButton.classList.remove("holding");

        label.textContent =
            t.cooldown + " · " + formatTime(remaining);

        return;
    }

    cuddleButton.disabled = false;

    cuddleButton.classList.remove("holding");

    label.textContent = holding
        ? t.searching
        : t.hold;
}


/* =========================
   НАЧАЛО УДЕРЖАНИЯ
========================= */

function startHolding(event) {

    if (event) event.preventDefault();

    if (holding || cuddling) return;

    if (Date.now() < cooldownEnd) return;

    holding = true;

    const t = translations[currentLanguage];

    statusElement.textContent = t.searching;

    updateCuddleButton();

    // Локальная имитация ответа второго человека.
    // Через 2 секунды начинается взаимное объятие.

    holdTimeout = setTimeout(() => {

        if (!holding) return;

        startCuddle();

    }, 2000);

}


/* =========================
   НАЧАЛО ВЗАИМНЫХ ОБЪЯТИЙ
========================= */

function startCuddle() {

    if (!holding || cuddling) return;

    cuddling = true;

    cuddleEnd =
        Date.now() + CUDDLE_DURATION * 1000;

    showEffect("cuddle");

    playActionSound("cuddle");

    startVibration();

    statusElement.textContent =
        translations[currentLanguage].hugging;

    updateCuddleButton();

    cuddleInterval = setInterval(() => {

        if (Date.now() >= cuddleEnd) {

            finishCuddle();

            return;
        }

        updateCuddleButton();

        startVibration();

    }, 2000);

}


/* =========================
   ЗАВЕРШЕНИЕ ОБЪЯТИЙ
========================= */

function finishCuddle() {

    clearTimeout(holdTimeout);
    clearInterval(cuddleInterval);

    holdTimeout = null;
    cuddleInterval = null;

    holding = false;

    stopVibration();

    if (cuddling) {

        cuddling = false;

        cooldownEnd =
            Date.now() + CUDDLE_COOLDOWN;

        try {

            localStorage.setItem(
                "cuddleCooldown",
                String(cooldownEnd)
            );

        } catch (error) {

            console.warn("Не удалось сохранить кулдаун");

        }

        statusElement.textContent =
            translations[currentLanguage].cooldown;

    } else {

        statusElement.textContent = "";

    }

    updateCuddleButton();
}


/* =========================
   СОБЫТИЯ КНОПОК
========================= */

actionButtons.forEach(button => {

    const action = button.dataset.action;

    if (action === "cuddle") {

        button.addEventListener(
            "pointerdown",
            event => {

                if (event.button !== 0) return;

                button.setPointerCapture(event.pointerId);

                startHolding(event);

            }
        );

        button.addEventListener(
            "pointerup",
            finishCuddle
        );

        button.addEventListener(
            "pointercancel",
            finishCuddle
        );

        button.addEventListener(
            "lostpointercapture",
            () => {

                if (holding || cuddling) {
                    finishCuddle();
                }

            }
        );

        button.addEventListener(
            "contextmenu",
            event => event.preventDefault()
        );

        return;
    }

    button.addEventListener("click", () => {

        handleAction(button);

    });

});


/* =========================
   ОСТАНОВКА ПРИ СВЕРТЫВАНИИ
========================= */

document.addEventListener("visibilitychange", () => {

    if (document.hidden && (holding || cuddling)) {

        finishCuddle();

    }

});

window.addEventListener("blur", () => {

    if (holding || cuddling) {
        finishCuddle();
    }

});


/* =========================
   ОБНОВЛЕНИЕ КУЛДАУНА
========================= */

setInterval(() => {

    if (!cuddling && !holding) {
        updateCuddleButton();
    }

}, 1000);


/* =========================
   ЗАПУСК
========================= */

updateLanguage();
connectBackend();