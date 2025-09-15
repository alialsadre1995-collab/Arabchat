const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const PORT = process.env.PORT || 3000;
const ADMIN_CODE = process.env.ADMIN_CODE || "arab77"; // غيّرها من إعدادات Render

app.use(express.static(__dirname));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// ===== حالة الغرفة =====
const ROOM = "#الوطن_العربي";
const users = new Map(); // socket.id -> {nick, ip, isOp}
const bansByIP = new Set();

function clientIP(socket){
  // Render يمرر IP الحقيقي عبر x-forwarded-for
  const xf = socket.handshake.headers["x-forwarded-for"];
  if (xf && typeof xf === "string") return xf.split(",")[0].trim();
  return socket.handshake.address || "0.0.0.0";
}

function nicksList(){
  return Array.from(users.values()).map(u=>u.nick);
}

function sys(room, text){
  io.to(room).emit("sys", text);
}

io.on("connection", (socket) => {
  const ip = clientIP(socket);
  if (bansByIP.has(ip)) {
    socket.emit("sys", "🚫 تم حظرك من الدخول.");
    return socket.disconnect(true);
  }

  let nick = "ضيف" + Math.floor(Math.random()*9999);
  let isOp = false;

  socket.join(ROOM);
  users.set(socket.id, { nick, ip, isOp });

  // إعلام بالدخول
  socket.emit("hello", { room: ROOM, nick, users: nicksList() });
  sys(ROOM, `✅ ${nick} انضم إلى الغرفة`);

  socket.on("set-nick", (newNick) => {
    if (!newNick) return;
    newNick = String(newNick).slice(0, 20).trim() || nick;
    const old = nick;
    nick = newNick;
    const u = users.get(socket.id); if (u) u.nick = nick;
    sys(ROOM, `👤 ${old} أصبح اسمه ${nick}`);
    io.to(ROOM).emit("nicks", nicksList());
  });

  socket.on("chat", (text) => {
    if (!text) return;
    text = String(text).slice(0, 1000);

    // أوامر تبدأ بـ /
    if (text.startsWith("/")){
      const [rawCmd, ...rest] = text.slice(1).split(" ");
      const cmd = rawCmd.toLowerCase();
      const arg = rest.join(" ").trim();

      switch(cmd){
        case "login": {
          // /login SECRET
          if (arg === ADMIN_CODE){
            isOp = true;
            const u = users.get(socket.id); if (u) u.isOp = true;
            socket.emit("sys", "🔑 تمت ترقيتك إلى مشرف (OP).");
          } else {
            socket.emit("sys", "❌ رمز المشرف غير صحيح.");
          }
          break;
        }
        case "who":
        case "nicks":
          socket.emit("list", nicksList());
          break;

        case "kick": {
          if (!isOp) { socket.emit("sys", "❌ الأمر للمشرفين فقط."); break; }
          const targetNick = arg;
          const entry = Array.from(users.entries()).find(([,u])=>u.nick===targetNick);
          if (!entry){ socket.emit("sys", "⚠ المستخدم غير موجود."); break; }
          const [sid, u] = entry;
          io.sockets.sockets.get(sid)?.emit("sys", "🚫 تم طردك من الغرفة.");
          io.sockets.sockets.get(sid)?.leave(ROOM);
          io.sockets.sockets.get(sid)?.disconnect(true);
          users.delete(sid);
          sys(ROOM, `⛔ ${targetNick} تم طرده بواسطة ${nick}`);
          io.to(ROOM).emit("nicks", nicksList());
          break;
        }

        case "ban": {
          if (!isOp) { socket.emit("sys", "❌ الأمر للمشرفين فقط."); break; }
          const targetNick = arg;
          const entry = Array.from(users.entries()).find(([,u])=>u.nick===targetNick);
          if (!entry){ socket.emit("sys", "⚠ المستخدم غير موجود."); break; }
          const [sid, u] = entry;
          bansByIP.add(u.ip);
          io.sockets.sockets.get(sid)?.emit("sys", "🚫 تم حظرك.");
          io.sockets.sockets.get(sid)?.disconnect(true);
          users.delete(sid);
          sys(ROOM, `🚫 ${targetNick} (IP: ${u.ip}) تم حظره بواسطة ${nick}`);
          io.to(ROOM).emit("nicks", nicksList());
          break;
        }

        case "banip": {
          if (!isOp) { socket.emit("sys", "❌ الأمر للمشرفين فقط."); break; }
          const ipArg = arg.trim();
          if (!ipArg){ socket.emit("sys", "الاستخدام: /banip 1.2.3.4"); break; }
          bansByIP.add(ipArg);
          sys(ROOM, `🚫 تم حظر IP ${ipArg} بواسطة ${nick}`);
          // طرد أي متصلين بهذا الـ IP
          for (const [sid, u] of users.entries()){
            if (u.ip === ipArg){
              io.sockets.sockets.get(sid)?.emit("sys", "🚫 تم حظرك.");
              io.sockets.sockets.get(sid)?.disconnect(true);
              users.delete(sid);
            }
          }
          io.to(ROOM).emit("nicks", nicksList());
          break;
        }

        default:
          socket.emit("sys", "❔ أمر غير معروف.");
      }
      return;
    }

    // رسالة عادية
    io.to(ROOM).emit("chat", { nick, text, isOp });
  });

  socket.on("disconnect", () => {
    users.delete(socket.id);
    sys(ROOM, `👋 ${nick} غادر الغرفة`);
    io.to(ROOM).emit("nicks", nicksList());
  });
});

server.listen(PORT, () => {
  console.log("ArabChat running on port " + PORT);
});
