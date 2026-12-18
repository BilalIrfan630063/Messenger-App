const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

app.get("/", (req, res) => {
  res.json({ status: "Backend Running", port: 5000 });
});

// MongoDB Connection
mongoose.connect("mongodb://127.0.0.1:27017/messenger")
  .then(async () => {
    const db = mongoose.connection.db;
    for (const name of ["users", "messages", "contacts", "statuses", "calls", "groups"]) {
      const exists = await db.listCollections({ name }).hasNext();
      if (!exists) await db.createCollection(name);
    }
    console.log("MongoDB Connected: messenger database ready");
  })
  .catch((err) => console.log("MongoDB Error:", err.message));

// User Ka Design
const User = mongoose.model("User", new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  password: String,
  about: { type: String, default: "Available" },
  avatar: String,
  pinned: { type: [String], default: [] },
  archived: { type: [String], default: [] }
}));

// Message Ka Design
const Message = mongoose.model("Message", new mongoose.Schema({
  sender: String,
  receiver: String,
  text: String,
  type: { type: String, default: "text" },
  audio: String,
  media: String,
  mediaName: String,
  duration: Number,
  replyTo: String,
  edited: { type: Boolean, default: false },
  deleted: { type: Boolean, default: false },
  seen: { type: Boolean, default: false },
  time: { type: Date, default: Date.now }
}));

const Contact = mongoose.model("Contact", new mongoose.Schema({
  owner: { type: String, required: true },
  name: { type: String, required: true },
  number: { type: String, required: true },
  time: { type: Date, default: Date.now }
}));

const Status = mongoose.model("Status", new mongoose.Schema({
  owner: String,
  text: String,
  media: String,
  time: { type: Date, default: Date.now }
}));

const Call = mongoose.model("Call", new mongoose.Schema({
  owner: String,
  number: String,
  direction: { type: String, default: "outgoing" },
  type: { type: String, default: "voice" },
  time: { type: Date, default: Date.now }
}));

const Group = mongoose.model("Group", new mongoose.Schema({
  name: { type: String, required: true },
  owner: String,
  members: [String],
  avatar: String,
  time: { type: Date, default: Date.now }
}));

// Token Check Karna (ID Card Check)
function auth(req, res, next) {
  try {
    const token = req.headers.authorization.split(" ")[1];
    req.user = jwt.verify(token, "secret123");
    next();
  } catch {
    res.status(401).json({ message: "Login Karo Pehle" });
  }
}

// Signup
app.post("/api/signup", async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.findOne({ email }))
    return res.status(400).json({ message: "Ye Email Pehle Se Hai" });

  const hash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, password: hash });
  const token = jwt.sign({ id: user._id, name: user.name }, "secret123");
  res.json({ id: user._id, name: user.name, email, token });
});

// Login
app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.password)))
    return res.status(400).json({ message: "Email Ya Password Ghalat Hai" });

  const token = jwt.sign({ id: user._id, name: user.name }, "secret123");
  res.json({ id: user._id, name: user.name, email, token });
});

// Saare Users (Apne Ilawa)
app.get("/api/users", auth, async (req, res) => {
  const query = { _id: { $ne: req.user.id } };
  if (req.query.search?.trim()) {
    query.name = { $regex: req.query.search.trim(), $options: "i" };
  }
  const users = await User.find(query, "name email about avatar");
  res.json(users);
});

app.get("/api/profile", auth, async (req, res) => {
  const profile = await User.findById(req.user.id, "name email about avatar pinned archived");
  res.json(profile);
});

app.put("/api/profile", auth, async (req, res) => {
  const profile = await User.findByIdAndUpdate(req.user.id, {
    name: req.body.name,
    about: req.body.about,
    avatar: req.body.avatar
  }, { new: true, runValidators: true });
  res.json(profile);
});

app.patch("/api/chats/:id", auth, async (req, res) => {
  const user = await User.findById(req.user.id);
  const field = req.body.action === "pin" ? "pinned" : "archived";
  const values = new Set(user[field]);
  if (req.body.active) values.add(req.params.id);
  else values.delete(req.params.id);
  user[field] = [...values];
  await user.save();
  res.json({ pinned: user.pinned, archived: user.archived });
});

// Saved Contacts
app.get("/api/contacts", auth, async (req, res) => {
  const contacts = await Contact.find({ owner: req.user.id }).sort({ time: -1 });
  res.json(contacts);
});

app.post("/api/contacts", auth, async (req, res) => {
  const { name, number } = req.body;
  if (!name?.trim() || !number?.trim())
    return res.status(400).json({ message: "Name Aur Number Chahiye" });

  const contact = await Contact.create({
    owner: req.user.id,
    name: name.trim(),
    number: number.trim()
  });
  res.status(201).json(contact);
});

app.delete("/api/contacts/:id", auth, async (req, res) => {
  const contact = await Contact.findOneAndDelete({
    _id: req.params.id,
    owner: req.user.id
  });
  if (!contact) return res.status(404).json({ message: "Contact nahi mila" });
  res.json({ ok: true });
});

app.get("/api/status", auth, async (req, res) => {
  const statuses = await Status.find({ time: { $gt: new Date(Date.now() - 86400000) } })
    .sort({ time: -1 });
  res.json(statuses);
});

app.post("/api/status", auth, async (req, res) => {
  const status = await Status.create({ owner: req.user.id, text: req.body.text, media: req.body.media });
  res.status(201).json(status);
});

app.get("/api/calls", auth, async (req, res) => {
  const calls = await Call.find({ owner: req.user.id }).sort({ time: -1 }).limit(50);
  res.json(calls);
});

app.post("/api/calls", auth, async (req, res) => {
  const call = await Call.create({
    owner: req.user.id,
    number: req.body.number,
    direction: req.body.direction || "outgoing",
    type: req.body.type || "voice"
  });
  res.status(201).json(call);
});

app.get("/api/groups", auth, async (req, res) => {
  const groups = await Group.find({ members: req.user.id }).sort({ time: -1 });
  res.json(groups);
});

app.post("/api/groups", auth, async (req, res) => {
  const group = await Group.create({
    name: req.body.name,
    owner: req.user.id,
    members: [req.user.id, ...(req.body.members || [])]
  });
  res.status(201).json(group);
});

// Chat List (Jin Se Baat Hui Hai)
app.get("/api/chats", auth, async (req, res) => {
  const msgs = await Message.find({
    $or: [{ sender: req.user.id }, { receiver: req.user.id }]
  }).sort({ time: -1 });

  const seen = new Set(), chats = [];
  for (const m of msgs) {
    const other = m.sender === req.user.id ? m.receiver : m.sender;
    if (!seen.has(other)) {
      seen.add(other);
      const unseenCount = await Message.countDocuments({
        sender: other,
        receiver: req.user.id,
        seen: false
      });
      chats.push({
        userId: other,
        lastMessage: m.type === "voice" ? "Voice message" : m.text,
        time: m.time,
        unseenCount
      });
    }
  }
  res.json(chats);
});

// Ek User Ke Saath Saare Messages
app.get("/api/messages/:id", auth, async (req, res) => {
  await Message.updateMany(
    { sender: req.params.id, receiver: req.user.id }, { seen: true });

  const msgs = await Message.find({
    $or: [
      { sender: req.user.id, receiver: req.params.id },
      { sender: req.params.id, receiver: req.user.id }
    ]
  }).sort({ time: 1 });
  res.json(msgs);
});

// Real-Time Connection (Message Foran Pohnchana)
const clients = {};
app.get("/api/events", (req, res) => {
  const user = jwt.verify(req.query.token, "secret123");
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  clients[user.id] = res;
  req.on("close", () => delete clients[user.id]);
});

// Message Bhejna
app.post("/api/messages", auth, async (req, res) => {
  const msg = await Message.create({
    sender: req.user.id,
    receiver: req.body.receiver,
    text: req.body.text,
    type: req.body.type || "text",
    audio: req.body.audio,
    media: req.body.media,
    mediaName: req.body.mediaName,
    duration: req.body.duration,
    replyTo: req.body.replyTo
  });

  // Dusre User Ko Foran Bhej Do
  if (clients[req.body.receiver])
    clients[req.body.receiver].write(`data: ${JSON.stringify(msg)}\n\n`);

  res.json(msg);
});

app.patch("/api/messages/:id", auth, async (req, res) => {
  const msg = await Message.findOne({ _id: req.params.id, sender: req.user.id });
  if (!msg) return res.status(404).json({ message: "Message nahi mila" });
  if (req.body.action === "delete") {
    msg.deleted = true;
    msg.text = "This message was deleted";
  } else {
    msg.text = req.body.text;
    msg.edited = true;
  }
  await msg.save();
  res.json(msg);
});

app.post("/api/typing", auth, (req, res) => {
  if (clients[req.body.receiver]) {
    clients[req.body.receiver].write(`data: ${JSON.stringify({
      type: "typing",
      sender: req.user.id,
      active: req.body.active
    })}\n\n`);
  }
  res.json({ ok: true });
});

app.post("/api/call-signal", auth, (req, res) => {
  const { receiver, signal } = req.body;
  if (clients[receiver]) {
    clients[receiver].write(`data: ${JSON.stringify({
      type: "call-signal",
      sender: req.user.id,
      signal
    })}\n\n`);
  }
  res.json({ ok: true });
});

app.listen(5000, () => console.log("Server Running: 5000"));