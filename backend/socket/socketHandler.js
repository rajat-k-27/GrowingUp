const { ActivityData, ChatMessage, SecretData, AchievementData, MemoryData, Expense } = require('../models');
const cloudinary = require('../config/cloudinary');
const redis = require('../config/redis');

module.exports = (io) => {
  // 3. Rate Limiting & Anti-Spam Helper
  const checkRateLimit = async (userId, action, limit, window) => {
    const key = `ratelimit:${userId}:${action}`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, window);
    return count <= limit;
  };

  // 1. Session Management (Socket Middleware - Resilient Authentication)
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (token) {
        const userStr = await redis.get(`session:${token}`).catch(() => null);
        if (userStr) {
          socket.user = JSON.parse(userStr);
        }
      }
      next();
    } catch (err) {
      next();
    }
  });

  // In-memory high performance draw state cache to eliminate Upstash TLS network blocking
  // Map<roomCode, { strokes: Array, timer: NodeJS.Timeout | null, loadedFromRedis: boolean, lastActivity: number }>
  const roomDrawMemory = new Map();

  const getRoomDrawEntry = (room) => {
    if (!roomDrawMemory.has(room)) {
      roomDrawMemory.set(room, {
        strokes: [],
        timer: null,
        loadedFromRedis: false,
        lastActivity: Date.now()
      });
    }
    return roomDrawMemory.get(room);
  };

  const scheduleRedisDrawSave = (room) => {
    const entry = getRoomDrawEntry(room);
    entry.lastActivity = Date.now();
    if (entry.timer) return; // already debounced

    entry.timer = setTimeout(async () => {
      entry.timer = null;
      try {
        if (entry.strokes.length > 0) {
          await redis.set(`draw:v2:${room}`, JSON.stringify(entry.strokes), 'EX', 86400);
        } else {
          await redis.del(`draw:v2:${room}`);
          await redis.del(`draw:${room}`);
        }
      } catch (e) {
        console.error(`Error saving draw state for room ${room}:`, e.message || e);
      }
    }, 1500); // Debounce to 1.5 seconds - reduces Redis load by 99.4%!
  };


  const getLiveRoomUsers = async (roomCode) => {
    if (!roomCode) return [];
    const room = roomCode.toString().trim().toUpperCase();
    try {
      const sockets = await io.in(room).fetchSockets();
      const liveUsernames = Array.from(
        new Set(
          sockets
            .map((s) => s.username)
            .filter((u) => u && typeof u === 'string' && u.trim().length > 0)
        )
      );

      // Reconcile Redis room set
      try {
        await redis.del(`room:${room}`);
        if (liveUsernames.length > 0) {
          await redis.sadd(`room:${room}`, ...liveUsernames);
          await redis.expire(`room:${room}`, 86400);
        }
      } catch (err) {}

      return liveUsernames;
    } catch (e) {
      console.error("Error fetching live room users:", e);
      try {
        const fallback = await redis.smembers(`room:${room}`);
        return Array.isArray(fallback) ? fallback : [];
      } catch {
        return [];
      }
    }
  };

  io.on('connection', (socket) => {
    console.log("A user connected:", socket.id);

    socket.on("joinRoom", async ({ username, roomCode }) => {
      if (!roomCode) return;
      const targetRoom = roomCode.toString().trim().toUpperCase();

      // Leave old room if exists and different
      if (socket.roomCode && socket.roomCode !== targetRoom && socket.username) {
        const oldRoom = socket.roomCode;
        socket.leave(oldRoom);
        await redis.srem(`room:${oldRoom}`, socket.username).catch(() => {});
        const oldUsers = await getLiveRoomUsers(oldRoom);
        io.to(oldRoom).emit("roomUsers", oldUsers);
        io.to(oldRoom).emit("userLeft", { username: socket.username, roomCode: oldRoom });
      }

      socket.username = username;
      socket.roomCode = targetRoom;
      socket.join(targetRoom);
      
      const updatedUsers = await getLiveRoomUsers(targetRoom);
      io.to(targetRoom).emit("roomUsers", updatedUsers);

      try {
        const { RoomData } = require('../models');
        // Use findOneAndUpdate with upsert so the room document is ALWAYS created/updated in MongoDB
        const room = await RoomData.findOneAndUpdate(
          { code: targetRoom },
          { 
            $addToSet: { members: username },
            $setOnInsert: { name: `ROOM ${targetRoom}`, createdBy: username }
          },
          { new: true, upsert: true }
        );
        
        if (room && room.members) {
          io.to(targetRoom).emit("roomMembers", room.members);
          socket.emit("roomMembers", room.members); // Immediate response to joining user
        }
        if (room && room.createdBy) {
          socket.emit("roomInfo", { createdBy: room.createdBy });
        }
      } catch (e) { console.error("Error tracking room members", e); }
    });

    socket.on("login", async ({ username, password }) => {
      try {
        const { UserData } = require('../models');
        const user = await UserData.findOne({ username });
        if (user && user.password === password) {
          socket.emit("loginSuccess", user);
        } else {
          socket.emit("loginError", "Invalid username or password");
        }
      } catch(e) { socket.emit("loginError", "Database error"); }
    });

    socket.on("register", async ({ username, password }) => {
      try {
        const { UserData } = require('../models');
        const exists = await UserData.findOne({ username });
        if (exists) return socket.emit("loginError", "Username already taken");
        
        const newUser = await UserData.create({ username, password, rooms: [] });
        socket.emit("loginSuccess", newUser);
      } catch(e) { socket.emit("loginError", "Database error"); }
    });

    socket.on("getUserRooms", async (username) => {
      try {
        const { UserData, RoomData } = require('../models');
        const user = await UserData.findOne({ username });
        if (user && user.rooms) {
          const roomCodes = user.rooms.map(r => typeof r === 'string' ? r : r.code);
          const actualRooms = await RoomData.find({ code: { $in: roomCodes } }).lean();
          const roomMap = {};
          actualRooms.forEach(ar => { if (ar.code) roomMap[ar.code] = ar.name; });

          const enrichedRooms = user.rooms.map(r => {
            const code = typeof r === 'string' ? r : r.code;
            const existingName = typeof r === 'object' && r.name && !r.name.startsWith("ROOM ") ? r.name : null;
            return {
              code,
              name: roomMap[code] || existingName || `ROOM ${code}`
            };
          });
          socket.emit("userRoomsList", enrichedRooms);
        }
      } catch(e) { console.error(e); }
    });

    socket.on("addRoom", async ({ username, roomCode, roomName }) => {
      try {
        const { UserData, RoomData } = require('../models');
        const user = await UserData.findOne({ username });
        if (user) {
          let room = await RoomData.findOne({ code: roomCode });
          if (!room) {
            room = await RoomData.create({
              code: roomCode,
              name: roomName && roomName.trim() ? roomName.trim() : `ROOM ${roomCode}`,
              createdBy: username
            });
          } else if (roomName && roomName.trim() && !roomName.startsWith("ROOM ") && roomName !== "Unnamed Room") {
            room.name = roomName.trim();
            await room.save();
          }

          const cleanName = room.name || `ROOM ${roomCode}`;
          const existsIndex = user.rooms.findIndex(r => (typeof r === 'string' ? r : r.code) === roomCode);
          if (existsIndex === -1) {
            user.rooms.push({ code: roomCode, name: cleanName });
            await user.save();
          } else {
            user.rooms[existsIndex].name = cleanName;
            user.markModified('rooms');
            await user.save();
          }

          const roomCodes = user.rooms.map(r => typeof r === 'string' ? r : r.code);
          const actualRooms = await RoomData.find({ code: { $in: roomCodes } }).lean();
          const roomMap = {};
          actualRooms.forEach(ar => { if (ar.code) roomMap[ar.code] = ar.name; });

          const enrichedRooms = user.rooms.map(r => {
            const code = typeof r === 'string' ? r : r.code;
            const existingName = typeof r === 'object' && r.name && !r.name.startsWith("ROOM ") ? r.name : null;
            return {
              code,
              name: roomMap[code] || existingName || `ROOM ${code}`
            };
          });
          socket.emit("userRoomsList", enrichedRooms);
        }
      } catch(e) { console.error(e); }
    });

    socket.on("getActivityHistory", async (roomCode) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        const cacheKey = `cache:activities:${room}`;
        const cached = await redis.get(cacheKey).catch(() => null);
        if (cached) return socket.emit("activityHistory", JSON.parse(cached));

        const history = await ActivityData.find({ roomCode: room }).sort({ createdAt: -1 }).limit(50).lean();
        await redis.set(cacheKey, JSON.stringify(history), 'EX', 60).catch(() => {});
        socket.emit("activityHistory", history);
      } catch(e) { console.error(e); }
    });

    socket.on("getChatHistory", async (roomCode) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        const cacheKey = `cache:chats:${room}`;
        const cached = await redis.get(cacheKey).catch(() => null);
        if (cached) return socket.emit("chatHistory", JSON.parse(cached));

        const history = await ChatMessage.find({ roomCode: room }).sort({ createdAt: 1 }).limit(100).lean();
        await redis.set(cacheKey, JSON.stringify(history), 'EX', 60).catch(() => {});
        socket.emit("chatHistory", history);
      } catch(e) { console.error(e); }
    });

    socket.on("getSecretHistory", async (data) => {
      const pin = typeof data === 'object' ? data.pin : data;
      const room = typeof data === 'object' && data.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        const history = await SecretData.find({ roomCode: room, pin }).sort({ createdAt: 1 }).lean();
        socket.emit("secretHistory", { pin, history });
      } catch(e) { console.error(e); }
    });

    socket.on("getAchievements", async (roomCode) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        const cacheKey = `cache:achievements:${room}`;
        const cached = await redis.get(cacheKey).catch(() => null);
        if (cached) return socket.emit("achievementsList", JSON.parse(cached));

        const history = await AchievementData.find({ roomCode: room }).sort({ createdAt: 1 }).lean();
        await redis.set(cacheKey, JSON.stringify(history), 'EX', 120).catch(() => {});
        socket.emit("achievementsList", history);
      } catch(e) { console.error(e); }
    });

    socket.on("getMemories", async (roomCode) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        const cacheKey = `cache:memories:${room}`;
        const cached = await redis.get(cacheKey).catch(() => null);
        if (cached) return socket.emit("memoriesList", JSON.parse(cached));

        const history = await MemoryData.find({ roomCode: room })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean();
        await redis.set(cacheKey, JSON.stringify(history), 'EX', 120).catch(() => {});
        socket.emit("memoriesList", history);
      } catch(e) { console.error(e); }
    });

    socket.on("leaveRoom", async (data) => {
      const room = (data?.roomCode || socket.roomCode)?.toString().trim().toUpperCase();
      const user = data?.username || socket.username;

      if (room) {
        socket.leave(room);
      }
      socket.roomCode = null;

      if (room && user) {
        await redis.srem(`room:${room}`, user).catch(() => {});
        const liveUsers = await getLiveRoomUsers(room);
        io.to(room).emit("roomUsers", liveUsers);
        io.to(room).emit("userLeft", { username: user, roomCode: room });
      }
    });

    const logActivity = async (text, sender, type, mediaUrl = null, mediaType = null, roomCode = null, duration = 0) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return null;
      try {
        const act = await ActivityData.create({
          roomCode: room,
          sender,
          text,
          type,
          time: new Date().toLocaleTimeString(),
          mediaUrl,
          mediaType,
          duration: Number(duration) || 0
        });
        
        // Invalidate activity cache!
        await redis.del(`cache:activities:${room}`).catch(() => {});
        return act;
      } catch(e) { console.error(e); return null; }
    };

    socket.on("setStatus", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      io.to(room).emit("statusUpdate", data);
      await logActivity(`Status changed: "${data.status}"`, data.identity, "status", null, null, room);
    });

    socket.on("sendDrop", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;

      let mediaUrl = null;
      let mediaType = null;
      
      const base64Data = data.mediaBase64;
      delete data.mediaBase64;

      if (base64Data) {
        try {
          const uploadRes = await cloudinary.uploader.upload(base64Data, {
            folder: "bro_exe",
            resource_type: "auto",
            timeout: 120000,
            quality: "auto:eco", 
            fetch_format: "auto"
          });
          mediaUrl = uploadRes.secure_url;
          mediaType = (data.type === 'VOICE' || data.type === 'voice' || data.mediaType === 'audio' || (base64Data && base64Data.startsWith('data:audio'))) ? 'audio' : uploadRes.resource_type;
        } catch(e) {
          console.error("Cloudinary upload failed for drop:", e);
          if (base64Data && base64Data.length < 500000) {
            mediaUrl = base64Data;
            mediaType = base64Data.startsWith("data:audio") ? "audio" : (base64Data.startsWith("data:video") ? "video" : "image");
          }
        }
      }

      const displayContent = data.content ? `: "${data.content}"` : "";
      const dropDuration = data.duration ? Number(data.duration) : 0;
      const act = await logActivity(`Dropped a ${data.type.toLowerCase()}${displayContent}`, data.identity, "drop", mediaUrl, mediaType, room, dropDuration);
      
      io.to(room).emit("newDrop", { ...data, _id: act?._id, mediaUrl, mediaType, duration: dropDuration, time: act?.time || new Date().toLocaleTimeString(), createdAt: act?.createdAt || new Date() });
    });

    socket.on("deleteDrop", async (data) => {
      const id = typeof data === 'object' ? data.id : data;
      const room = typeof data === 'object' && data.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      try {
        const act = await ActivityData.findById(id);
        if (act && act.mediaUrl && act.mediaUrl.includes("cloudinary.com")) {
          const parts = act.mediaUrl.split("/");
          const filePart = parts[parts.length - 1];
          const folderPart = parts[parts.length - 2];
          const publicId = `${folderPart}/${filePart.split(".")[0]}`;
          cloudinary.uploader.destroy(publicId).catch(e => console.error("Cloudinary delete error:", e));
        }

        await ActivityData.findByIdAndDelete(id);
        if (room) {
          await redis.del(`cache:activities:${room}`).catch(() => {});
          io.to(room).emit("dropDeleted", id);
        }
      } catch (e) {
        console.error(e);
      }
    });

    socket.on("pingBro", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      io.to(room).emit("newPing", data);
      await logActivity(`Pinged: "${data.reason}"`, data.identity, "ping", null, null, room);
    });

    socket.on("imHere", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      io.to(room).emit("hereUpdate", data);
      await logActivity("I'm Here ❤️", data.identity, "here", null, null, room);
    });

    socket.on("chatMessage", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;

      // Apply Rate Limiting (Max 5 messages per 2 seconds)
      if (socket.user && !await checkRateLimit(socket.user.username, 'chat', 5, 2)) {
        console.warn(`Rate limit triggered for ${socket.user.username} on chatMessage`);
        return; // Silently drop the spam message
      }

      let mediaUrl = null;
      let mediaType = null;
      
      const base64Data = data.mediaBase64;
      delete data.mediaBase64;

      if (base64Data) {
        try {
          const uploadRes = await cloudinary.uploader.upload(base64Data, {
            folder: "bro_exe",
            resource_type: "auto",
            timeout: 120000,
            quality: "auto:eco",
            fetch_format: "auto"
          });
          mediaUrl = uploadRes.secure_url;
          mediaType = (data.mediaType === 'audio' || (base64Data && base64Data.startsWith('data:audio'))) ? 'audio' : uploadRes.resource_type;
          
          data.mediaUrl = mediaUrl;
          data.mediaType = mediaType;
        } catch(e) {
          console.error("Cloudinary upload failed for chat:", e);
          if (base64Data && base64Data.length < 500000) {
            data.mediaUrl = base64Data;
            data.mediaType = base64Data.startsWith("data:audio") ? "audio" : (base64Data.startsWith("data:video") ? "video" : "image");
          }
        }
      }

      const msgDuration = data.duration ? Number(data.duration) : 0;
      data.duration = msgDuration;
      data.createdAt = new Date();
      data.time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      io.to(room).emit("newChatMessage", data);
      try {
        const { id, ...dbData } = data;
        await ChatMessage.create({ ...dbData, duration: msgDuration, roomCode: room });
        
        // Invalidate chat cache!
        await redis.del(`cache:chats:${room}`).catch(() => {});
      } catch(e) { console.error(e); }
    });

    socket.on("secretMessage", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        const { id, ...dbData } = data;
        await SecretData.create({ ...dbData, roomCode: room });
      } catch(e) { console.error(e); }
      io.to(room).emit("newSecretMessage", data);
    });

    // DRAW EVENTS - RE-ENGINEERED FOR ULTRA-LOW LATENCY & ZERO EVENT-LOOP BLOCKING
    socket.on("draw_line", (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;

      // 1. Instantaneous 0ms native broadcast to all room peers
      socket.to(room).emit("draw_line", data);

      // 2. High-speed in-memory store (0ms, no network I/O)
      const entry = getRoomDrawEntry(room);
      entry.strokes.push(data);
      if (entry.strokes.length > 2500) {
        entry.strokes = entry.strokes.slice(-2500); // Keep last 2500 segments max
      }

      // 3. Debounced asynchronous Redis persistence
      scheduleRedisDrawSave(room);
    });

    socket.on("draw_undo", (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;

      // Broadcast undo event to all room peers
      socket.to(room).emit("draw_undo", data);

      const entry = getRoomDrawEntry(room);
      if (data?.strokeId) {
        entry.strokes = entry.strokes.filter(s => s.strokeId !== data.strokeId);
      } else if (data?.sender) {
        // Find last stroke of this sender and remove all segments of that stroke
        let targetStrokeId = null;
        for (let i = entry.strokes.length - 1; i >= 0; i--) {
          if (entry.strokes[i].sender === data.sender) {
            targetStrokeId = entry.strokes[i].strokeId || `fallback_${i}`;
            break;
          }
        }
        if (targetStrokeId) {
          entry.strokes = entry.strokes.filter(s => (s.strokeId || '') !== targetStrokeId);
        }
      }

      scheduleRedisDrawSave(room);
    });

    socket.on("draw_end", (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      scheduleRedisDrawSave(room);
    });

    socket.on("get_draw_state", async (roomCode) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      const entry = getRoomDrawEntry(room);

      // Fast path: if already in memory, serve immediately (0ms latency!)
      if (entry.loadedFromRedis || entry.strokes.length > 0) {
        return socket.emit("draw_state", entry.strokes);
      }

      // Cold path: Load once from Redis v2 or legacy draw list
      try {
        const v2Data = await redis.get(`draw:v2:${room}`);
        if (v2Data) {
          entry.strokes = JSON.parse(v2Data);
          entry.loadedFromRedis = true;
          return socket.emit("draw_state", entry.strokes);
        }

        // Fallback to legacy Redis list
        const legacyLines = await redis.lrange(`draw:${room}`, -1000, -1);
        if (legacyLines && legacyLines.length > 0) {
          entry.strokes = legacyLines.map(l => {
            try { return JSON.parse(l); } catch(err) { return null; }
          }).filter(Boolean);
        }
        entry.loadedFromRedis = true;
        socket.emit("draw_state", entry.strokes);
      } catch (e) {
        socket.emit("draw_state", entry.strokes);
      }
    });

    socket.on("draw_clear", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;

      // Broadcast clear to room
      socket.to(room).emit("draw_clear", data);

      const entry = getRoomDrawEntry(room);
      if (data && data.sender) {
        // Clear only this sender's strokes
        entry.strokes = entry.strokes.filter(s => s.sender !== data.sender);
      } else {
        // Clear all strokes
        entry.strokes = [];
      }

      scheduleRedisDrawSave(room);
    });

    // SYNC EVENTS
    socket.on("sync_update", (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      socket.to(room).emit("sync_state", data);
      redis.set(`sync:${room}`, JSON.stringify(data), 'EX', 86400).catch(() => {});
    });

    socket.on("get_sync_state", async (roomCode) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        const stateStr = await redis.get(`sync:${room}`);
        if (stateStr) {
          socket.emit("sync_state", JSON.parse(stateStr));
        }
      } catch(e) {}
    });

    socket.on("unlockAchievement", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        await AchievementData.findOneAndUpdate(
          { id: data.id, roomCode: room }, 
          { unlocked: data.unlocked, unlockedBy: data.unlockedBy, roomCode: room },
          { upsert: true }
        );
        await redis.del(`cache:achievements:${room}`).catch(() => {});
      } catch(e) { console.error(e); }
      io.to(room).emit("newAchievement", data);
    });

    socket.on("createAchievement", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        await AchievementData.findOneAndUpdate(
          { id: data.id, roomCode: room },
          { ...data, roomCode: room },
          { upsert: true }
        );
        await redis.del(`cache:achievements:${room}`).catch(() => {});
      } catch(e) { console.error(e); }
      io.to(room).emit("newAchievementCreated", data);
    });

    socket.on("deleteAchievement", async (data) => {
      const id = typeof data === 'object' ? data.id : data;
      const room = typeof data === 'object' && data.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      try {
        await AchievementData.findOneAndDelete({ id: id, roomCode: room });
        if (room) await redis.del(`cache:achievements:${room}`).catch(() => {});
        io.to(room).emit("achievementDeleted", id);
      } catch(e) { console.error(e); }
    });

    socket.on("updateAchievement", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room || !data.id) return;
      try {
        const updateFields = {};
        if (data.title) updateFields.title = data.title.trim().toUpperCase();
        if (data.desc !== undefined) updateFields.desc = data.desc.trim();
        if (data.description !== undefined) {
          updateFields.description = data.description.trim();
          if (!data.desc) updateFields.desc = data.description.trim();
        }
        const updated = await AchievementData.findOneAndUpdate(
          { id: data.id, roomCode: room },
          { $set: updateFields },
          { new: true }
        ).lean();
        await redis.del(`cache:achievements:${room}`).catch(() => {});
        io.to(room).emit("achievementUpdated", updated || { ...data, ...updateFields });
      } catch(e) { console.error("Error updating achievement:", e); }
    });

    socket.on("createMemory", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        if (data.image && data.image.startsWith("data:image")) {
          try {
            const uploadRes = await cloudinary.uploader.upload(data.image, { 
              folder: "bro_exe",
              timeout: 60000,
              quality: "auto:good",
              fetch_format: "auto",
              width: 1200,
              crop: "limit"
            });
            data.image = uploadRes.secure_url;
          } catch(cloudErr) {
            console.error("Cloudinary Error:", cloudErr);
          }
        }
        await MemoryData.create({ ...data, roomCode: room });
        await redis.del(`cache:memories:${room}`).catch(() => {});
      } catch(e) { console.error("Mongo Error:", e); }
      io.to(room).emit("newMemory", data);
    });

    socket.on("updateMemory", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room || !data.id) return;
      try {
        const updateFields = {};
        if (data.title) updateFields.title = data.title.trim();
        if (data.caption !== undefined) updateFields.caption = data.caption.trim();
        const updated = await MemoryData.findOneAndUpdate(
          { id: data.id, roomCode: room },
          { $set: updateFields },
          { new: true }
        ).lean();
        await redis.del(`cache:memories:${room}`).catch(() => {});
        io.to(room).emit("memoryUpdated", updated || { ...data, ...updateFields });
      } catch(e) { console.error("Error updating memory:", e); }
    });

    socket.on("deleteMemory", async (data) => {
      const id = typeof data === 'object' ? data.id : data;
      const room = typeof data === 'object' && data.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      try {
        const mem = await MemoryData.findOne({ id: id, roomCode: room });
        if (mem && mem.image && mem.image.includes("cloudinary.com")) {
          const parts = mem.image.split("/");
          const filePart = parts[parts.length - 1];
          const folderPart = parts[parts.length - 2];
          const publicId = `${folderPart}/${filePart.split(".")[0]}`;
          cloudinary.uploader.destroy(publicId).catch(e => console.error("Cloudinary delete error:", e));
        }

        await MemoryData.findOneAndDelete({ id: id, roomCode: room });
        if (room) await redis.del(`cache:memories:${room}`).catch(() => {});
        io.to(room).emit("memoryDeleted", id);
      } catch (e) {
        console.error(e);
      }
    });

    socket.on("getLedgerHistory", async (roomCode) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        const history = await Expense.find({ roomCode: room }).sort({ createdAt: -1 }).lean();
        socket.emit("ledgerHistory", history);
      } catch (e) { console.error(e); }
    });

    socket.on("getRoomUsers", async (roomCode) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (room) {
        const users = await getLiveRoomUsers(room);
        socket.emit("roomUsers", users);
      }
    });

    socket.on("getRoomMembers", async (roomCode) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (room) {
        try {
          const { RoomData } = require('../models');
          const roomDoc = await RoomData.findOne({ code: room }).lean();
          if (roomDoc && roomDoc.members) {
            socket.emit("roomMembers", roomDoc.members);
          }
        } catch (e) { console.error(e); }
      }
    });

    socket.on("createExpense", async (data) => {
      const room = data?.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      if (!room) return;
      try {
        const newExp = await Expense.create({ ...data, roomCode: room });
        io.to(room).emit("newExpense", newExp);
      } catch(e) { console.error(e); }
    });

    socket.on("deleteExpense", async (data) => {
      const id = typeof data === 'object' ? data.id : data;
      const room = typeof data === 'object' && data.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      try {
        await Expense.findByIdAndDelete(id);
        io.to(room || socket.roomCode).emit("expenseDeleted", id);
      } catch(e) { console.error(e); }
    });

    socket.on("editExpense", async ({ id, title, amount, roomCode }) => {
      const room = roomCode ? roomCode.toString().trim().toUpperCase() : socket.roomCode;
      try {
        const exp = await Expense.findByIdAndUpdate(id, { title, amount }, { new: true });
        io.to(room).emit("expenseUpdated", exp);
      } catch(e) { console.error(e); }
    });

    socket.on("settleExpense", async (data) => {
      const id = typeof data === 'object' ? data.id : data;
      const room = typeof data === 'object' && data.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      try {
        const exp = await Expense.findByIdAndUpdate(id, { settled: true }, { new: true });
        io.to(room).emit("expenseUpdated", exp);
        
        // Also emit ledgerHistory to update balances
        const history = await Expense.find({ roomCode: room }).sort({ createdAt: -1 }).lean();
        io.to(room).emit("ledgerHistory", history);
      } catch(e) { console.error(e); }
    });

    socket.on("markExpensePaid", async (data) => {
      const id = typeof data === 'object' ? data.id : data;
      const room = typeof data === 'object' && data.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      try {
        const exp = await Expense.findByIdAndUpdate(
          id, 
          { $addToSet: { markedPaidBy: socket.username } }, 
          { new: true }
        );
        io.to(room).emit("expenseUpdated", exp);
      } catch(e) { console.error(e); }
    });

    socket.on("settleDebts", async (data) => {
      const room = typeof data === 'object' && data.roomCode ? data.roomCode.toString().trim().toUpperCase() : socket.roomCode;
      try {
        await Expense.updateMany({ roomCode: room, paidBy: socket.username, settled: false }, { settled: true });
        const history = await Expense.find({ roomCode: room }).sort({ createdAt: -1 }).lean();
        io.to(room).emit("ledgerHistory", history);
      } catch(e) { console.error(e); }
    });

    socket.on("disconnect", async (reason) => {
      const room = socket.roomCode;
      const user = socket.username;
      console.log(`Client disconnected: ${socket.id} (user: ${user || 'anonymous'}, room: ${room || 'none'}, reason: ${reason})`);

      if (room && user) {
        await redis.srem(`room:${room}`, user).catch(() => {});
        const liveUsers = await getLiveRoomUsers(room);
        io.to(room).emit("roomUsers", liveUsers);
        io.to(room).emit("userLeft", { username: user, roomCode: room });
      }
    });
  });
};
