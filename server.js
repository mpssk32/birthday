const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const multer = require("multer");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const DATA_DIR = path.join(__dirname, "data");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const STORE_FILE = path.join(DATA_DIR, "greetings.json");
const PUBLIC_DIR = path.join(__dirname, "public");

const MAX_VIDEO_SIZE = 150 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([".mp4", ".webm", ".ogg", ".ogv", ".mov", ".m4v"]);

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "mama2026";
const ADMIN_SESSION_TTL = 12 * 60 * 60 * 1000;
const ADMIN_COOKIE = "mom_admin";
const LOGIN_WINDOW = 15 * 60 * 1000;
const LOGIN_LIMIT = 10;

const adminSessions = new Map();
const loginAttempts = new Map();

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function saveGreetings(greetings) {
  fs.writeFileSync(STORE_FILE, JSON.stringify(greetings, null, 2), "utf8");
}

function loadGreetings() {
  if (!fs.existsSync(STORE_FILE)) {
    saveGreetings([]);
    return [];
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
    if (!Array.isArray(parsed)) {
      throw new Error("Greeting store is not an array");
    }
    return parsed;
  } catch (error) {
    console.error("Не удалось прочитать greetings.json:", error.message);
    const backup = `${STORE_FILE}.corrupt-${Date.now()}`;
    try {
      fs.renameSync(STORE_FILE, backup);
      console.error(`Повреждённый файл сохранён как ${path.basename(backup)}`);
    } catch (renameError) {
      console.error("Не удалось сохранить резервную копию:", renameError.message);
    }
    saveGreetings([]);
    return [];
  }
}

let greetings = loadGreetings();

function cleanLine(value, maxLength) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function cleanText(value, maxLength) {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLength);
}

function removeUploadedFile(file) {
  if (!file) return;
  fs.unlink(file.path, () => {});
}

function passwordsMatch(candidate, expected) {
  const candidateHash = crypto.createHash("sha256").update(String(candidate)).digest();
  const expectedHash = crypto.createHash("sha256").update(String(expected)).digest();
  return crypto.timingSafeEqual(candidateHash, expectedHash);
}

function readCookie(request, name) {
  const header = request.headers.cookie;
  if (!header) return null;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function getAdminSession(request) {
  const token = readCookie(request, ADMIN_COOKIE);
  if (!token) return null;

  const expiresAt = adminSessions.get(token);
  if (!expiresAt || expiresAt <= Date.now()) {
    adminSessions.delete(token);
    return null;
  }
  return token;
}

function canAttemptLogin(ip) {
  const now = Date.now();
  const attempt = loginAttempts.get(ip);

  if (!attempt || attempt.resetAt <= now) {
    loginAttempts.set(ip, { count: 0, resetAt: now + LOGIN_WINDOW });
    return true;
  }
  return attempt.count < LOGIN_LIMIT;
}

function registerFailedLogin(ip) {
  const now = Date.now();
  const attempt = loginAttempts.get(ip);
  if (!attempt || attempt.resetAt <= now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW });
    return;
  }
  attempt.count += 1;
}

function isSameOrigin(request) {
  const origin = request.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.get("host");
  } catch {
    return false;
  }
}

function videoFileExists(greeting) {
  if (greeting.type !== "video" || typeof greeting.videoUrl !== "string") return false;
  if (!greeting.videoUrl.startsWith("/uploads/")) return false;
  return fs.existsSync(path.join(UPLOAD_DIR, path.basename(greeting.videoUrl)));
}

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, UPLOAD_DIR),
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${Date.now()}-${crypto.randomUUID()}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_VIDEO_SIZE,
    files: 1,
    fields: 6,
    fieldSize: 16 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      const error = new Error("Поддерживаются видео MP4, WebM, OGG, MOV и M4V.");
      error.statusCode = 400;
      return callback(error);
    }
    callback(null, true);
  },
});

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.get("/healthz", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ status: "ok" });
});

app.use(express.static(PUBLIC_DIR, { extensions: ["html"] }));
app.use(
  "/uploads",
  express.static(UPLOAD_DIR, {
    maxAge: "7d",
    immutable: false,
    index: false,
    dotfiles: "deny",
  }),
);

app.use(express.json({ limit: "16kb" }));

app.get("/api/greetings", (_req, res) => {
  res.set("Cache-Control", "no-store");
  const payloadGreetings = greetings.map((greeting) =>
    greeting.type === "video"
      ? { ...greeting, videoMissing: !videoFileExists(greeting) }
      : greeting,
  );
  res.json({
    greetings: payloadGreetings,
    counts: {
      total: payloadGreetings.length,
      videos: payloadGreetings.filter((item) => item.type === "video" && !item.videoMissing)
        .length,
    },
  });
});

app.get("/api/admin/session", (request, response) => {
  response.set("Cache-Control", "no-store");
  response.json({ authenticated: Boolean(getAdminSession(request)) });
});

app.post("/api/admin/login", (request, response) => {
  const ip = request.ip || request.socket.remoteAddress || "unknown";

  if (!canAttemptLogin(ip)) {
    return response.status(429).json({
      error: "Слишком много попыток. Попробуйте снова через 15 минут.",
    });
  }

  const password = typeof request.body?.password === "string" ? request.body.password : "";

  if (!passwordsMatch(password, ADMIN_PASSWORD)) {
    registerFailedLogin(ip);
    return response.status(401).json({ error: "Неверный пароль." });
  }

  loginAttempts.delete(ip);
  const token = crypto.randomBytes(32).toString("hex");
  adminSessions.set(token, Date.now() + ADMIN_SESSION_TTL);

  response.cookie(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: request.secure,
    maxAge: ADMIN_SESSION_TTL,
    path: "/",
  });

  return response.json({ ok: true });
});

app.post("/api/admin/logout", (request, response) => {
  const token = getAdminSession(request);
  if (token) adminSessions.delete(token);

  response.clearCookie(ADMIN_COOKIE, {
    httpOnly: true,
    sameSite: "strict",
    secure: request.secure,
    path: "/",
  });
  return response.json({ ok: true });
});

app.post("/api/greetings", (req, res) => {
  upload.single("video")(req, res, (uploadError) => {
    if (uploadError) {
      removeUploadedFile(req.file);
      let message = uploadError.message || "Не удалось загрузить видео.";
      if (uploadError.code === "LIMIT_FILE_SIZE") {
        message = "Видео слишком большое. Максимальный размер — 150 МБ.";
      } else if (uploadError.code === "LIMIT_UNEXPECTED_FILE") {
        message = "Можно прикрепить только один видеофайл.";
      } else if (uploadError.code === "LIMIT_FIELD_VALUE") {
        message = "Текст получился слишком длинным.";
      }

      return res.status(uploadError.statusCode || 400).json({ error: message });
    }

    try {
      const type = req.body.type === "video" ? "video" : "text";
      const author = cleanLine(req.body.author, 48);
      const relation = cleanLine(req.body.relation, 48);
      const text = cleanText(req.body.text, 1200);

      if (author.length < 2) {
        removeUploadedFile(req.file);
        return res.status(400).json({ error: "Напишите, от кого поздравление." });
      }

      if (type === "text" && text.length < 3) {
        removeUploadedFile(req.file);
        return res.status(400).json({ error: "Добавьте текст поздравления." });
      }

      if (type === "video" && !req.file) {
        return res.status(400).json({ error: "Выберите видеофайл для поздравления." });
      }

      if (type === "text" && req.file) {
        removeUploadedFile(req.file);
        return res.status(400).json({ error: "Для текстового поздравления видео не нужно." });
      }

      const greeting = {
        id: crypto.randomUUID(),
        type,
        author,
        relation,
        text: type === "text" ? text : "",
        videoUrl: type === "video" ? `/uploads/${req.file.filename}` : null,
        createdAt: new Date().toISOString(),
      };

      greetings.unshift(greeting);
      saveGreetings(greetings);

      return res.status(201).json({ greeting });
    } catch (error) {
      removeUploadedFile(req.file);
      console.error("Ошибка при сохранении поздравления:", error);
      return res.status(500).json({ error: "Не удалось сохранить поздравление. Попробуйте ещё раз." });
    }
  });
});

app.delete("/api/greetings/:id", (request, response) => {
  if (!getAdminSession(request)) {
    return response.status(401).json({ error: "Требуется вход администратора." });
  }

  if (!isSameOrigin(request)) {
    return response.status(403).json({ error: "Запрос отклонён." });
  }

  const index = greetings.findIndex((item) => item.id === request.params.id);
  if (index === -1) {
    return response.status(404).json({ error: "Поздравление не найдено." });
  }

  const [removed] = greetings.splice(index, 1);
  saveGreetings(greetings);

  if (removed.videoUrl && removed.videoUrl.startsWith("/uploads/")) {
    const filename = path.basename(removed.videoUrl);
    fs.unlink(path.join(UPLOAD_DIR, filename), (error) => {
      if (error && error.code !== "ENOENT") {
        console.error("Не удалось удалить видео:", error.message);
      }
    });
  }

  return response.json({ ok: true, id: removed.id });
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Страница не найдена." });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (res.headersSent) return;
  res.status(500).json({ error: "Что-то пошло не так. Попробуйте ещё раз." });
});

app.listen(PORT, () => {
  console.log("");
  console.log("  ✦ Поздравления для Оли готовы");
  console.log(`  ✦ Откройте http://localhost:${PORT}`);
  console.log(`  ✦ В коллекции уже ${greetings.length} поздравлений`);
  console.log("");
});
