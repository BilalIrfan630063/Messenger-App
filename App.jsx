import { useState, useEffect, useRef } from "react";
import "./App.css";

const API = "http://localhost:5000/api";

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("user")));
  const [isLogin, setIsLogin] = useState(true);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [users, setUsers] = useState([]);
  const [chats, setChats] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [utility, setUtility] = useState(null);
  const [phone, setPhone] = useState("");
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [callHistory, setCallHistory] = useState([]);
  const [newContact, setNewContact] = useState({ name: "", number: "" });
  const [localContacts, setLocalContacts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [profile, setProfile] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [typing, setTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [aiAutoReply, setAiAutoReply] = useState(true);
  const [groupName, setGroupName] = useState("");
  const [statusText, setStatusText] = useState("");
  const [callState, setCallState] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [notificationToast, setNotificationToast] = useState(null);
  const bottomRef = useRef(null);
  const selectedRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const durationRef = useRef(0);
  const mediaRef = useRef(null);
  const typingTimerRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const usersRef = useRef([]);
  const toastTimerRef = useRef(null);
  selectedRef.current = selected;
  usersRef.current = users;

  const headers = { "Content-Type": "application/json",
    Authorization: `Bearer ${user?.token}` };

  // Login Ke Baad Users Aur Chats Le Aao
  useEffect(() => {
    if (!user) return;
    Promise.all([
      fetch(`${API}/users`, { headers }).then(r => r.json()),
      fetch(`${API}/chats`, { headers }).then(r => r.json()),
      fetch(`${API}/contacts`, { headers }).then(r => r.json()),
      fetch(`${API}/groups`, { headers }).then(r => r.json()),
      fetch(`${API}/status`, { headers }).then(r => r.json()),
      fetch(`${API}/profile`, { headers }).then(r => r.json()),
      fetch(`${API}/calls`, { headers }).then(r => r.json())
    ]).then(([u, c, contacts, groupList, statusList, profileData, callList]) => {
      setUsers(u);
      setChats(c);
      setLocalContacts(contacts);
      setGroups(groupList);
      setStatuses(statusList);
      setProfile(profileData);
      setCallHistory(callList);
    });

    // Real-Time: Naya Message Aaye To Foran Dikhao
    const es = new EventSource(`${API}/events?token=${user.token}`);
    es.onmessage = (e) => {
      const event = JSON.parse(e.data);
      if (event.type === "typing") {
        if (selectedRef.current?._id === event.sender) setTyping(event.active);
        return;
      }
      if (event.type === "call-signal") {
        handleCallSignal(event.sender, event.signal);
        return;
      }
      if (selectedRef.current?._id === event.sender)
        setMessages(prev => [...prev, event]);
      notifyMessage(event);
      fetch(`${API}/chats`, { headers }).then(r => r.json()).then(setChats);
    };
    return () => es.close();
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (callState && localVideoRef.current && localStreamRef.current)
      localVideoRef.current.srcObject = localStreamRef.current;
  }, [callState]);

  useEffect(() => {
    const unread = chats.reduce((total, chat) => total + (chat.unseenCount || 0), 0);
    document.title = unread ? `(${unread}) New messages - vite-project` : "vite-project";
    return () => { document.title = "vite-project"; };
  }, [chats]);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    clearTimeout(toastTimerRef.current);
    streamRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  async function handleAuth(e) {
    e.preventDefault();
    const res = await fetch(`${API}/${isLogin ? "login" : "signup"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form)
    });
    const data = await res.json();
    if (!res.ok) return alert(data.message);
    localStorage.setItem("user", JSON.stringify(data));
    setUser(data);
    if ("Notification" in window && Notification.permission === "default")
      Notification.requestPermission();
  }

  function notifyMessage(message) {
    const isCurrentChat = selectedRef.current?._id === message.sender;
    if (isCurrentChat && !document.hidden) return;

    const sender = usersRef.current.find(u => u._id === message.sender);
    const senderName = sender?.name || "New message";
    const text = message.type === "voice" ? "Sent a voice message" : message.text;

    setNotificationToast({ senderName, text });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setNotificationToast(null), 4200);

    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(senderName, {
        body: text,
        icon: sender?.avatar || undefined,
        tag: `message-${message.sender}`
      });
    }
  }

  async function openChat(u) {
    setSelected(u);
    const res = await fetch(`${API}/messages/${u._id}`, { headers });
    setMessages(await res.json());
    fetch(`${API}/chats`, { headers }).then(r => r.json()).then(setChats);
  }

  async function searchUsers(e) {
    e.preventDefault();
    const res = await fetch(`${API}/users?search=${encodeURIComponent(search.trim())}`, { headers });
    const foundUsers = await res.json();
    if (!res.ok) return alert(foundUsers.message || "Search fail hua");
    setUsers(foundUsers);
  }

  function aiReply(message) {
    const lower = message.toLowerCase();
    if (lower.includes("hello") || lower.includes("hi"))
      return "Hello! How can I help you today?";
    if (lower.includes("help"))
      return "I'm your AI assistant. Ask me about your chats, calls, or anything you need.";
    if (lower.includes("thank"))
      return "You're welcome! Happy to help.";
    return "Got it! I can help with that. Tell me a little more.";
  }

  async function sendMessage(e, payload = null) {
    e?.preventDefault();
    const body = payload || { type: "text", text };
    if (body.type === "text" && !body.text.trim()) return;

    if (editing) {
      const res = await fetch(`${API}/messages/${editing._id}`, {
        method: "PATCH", headers,
        body: JSON.stringify({ text: body.text })
      });
      const updated = await res.json();
      setMessages(prev => prev.map(m => m._id === updated._id ? updated : m));
      setEditing(null); setText("");
      return;
    }

    const res = await fetch(`${API}/messages`, {
      method: "POST", headers,
      body: JSON.stringify({ receiver: selected._id, replyTo: replyTo?._id, ...body })
    });
    const msg = await res.json();
    setMessages(prev => [...prev, msg]);
    setText(""); setReplyTo(null);

    if (aiAutoReply && body.type === "text") {
      setTimeout(() => {
        setMessages(prev => [...prev, {
          _id: `ai-${Date.now()}`,
          sender: selected._id,
          text: aiReply(body.text),
          type: "text",
          time: new Date()
        }]);
      }, 700);
    }
  }

  function handleTyping(value) {
    setText(value);
    if (!selected) return;
    fetch(`${API}/typing`, {
      method: "POST", headers,
      body: JSON.stringify({ receiver: selected._id, active: true })
    });
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => fetch(`${API}/typing`, {
      method: "POST", headers,
      body: JSON.stringify({ receiver: selected._id, active: false })
    }), 900);
  }

  async function handleMedia(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => sendMessage(null, {
      type: file.type.startsWith("image") ? "image" : "file",
      media: reader.result,
      mediaName: file.name,
      text: file.name
    });
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function messageAction(msg, action) {
    if (action === "reply") return setReplyTo(msg);
    if (action === "edit") {
      setEditing(msg); setText(msg.text); return;
    }
    const res = await fetch(`${API}/messages/${msg._id}`, {
      method: "PATCH", headers,
      body: JSON.stringify({ action: "delete" })
    });
    const updated = await res.json();
    setMessages(prev => prev.map(m => m._id === updated._id ? updated : m));
  }

  async function startVoiceRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      durationRef.current = 0;
      setRecordingSeconds(0);
      setIsRecording(true);

      recorder.ondataavailable = e => {
        if (e.data.size) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        clearInterval(timerRef.current);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
        const reader = new FileReader();
        reader.onloadend = () => sendMessage(null, {
          type: "voice",
          audio: reader.result,
          duration: durationRef.current,
          text: "Voice message"
        });
        reader.readAsDataURL(blob);
      };

      recorder.start();
      timerRef.current = setInterval(() => {
        durationRef.current += 1;
        setRecordingSeconds(durationRef.current);
      }, 1000);
    } catch {
      alert("Microphone access allow karo.");
    }
  }

  function stopVoiceRecording() {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
      setIsRecording(false);
    }
  }

  function logout() {
    localStorage.removeItem("user");
    setUser(null); setSelected(null);
  }

  function makeCall() {
    const number = phone.trim();
    if (!number) return;
    saveCall(number);
    setPhone("");
    setKeypadOpen(false);
  }

  async function saveContact(e) {
    e.preventDefault();
    if (!newContact.name.trim() || !newContact.number.trim()) return;

    const res = await fetch(`${API}/contacts`, {
      method: "POST",
      headers,
      body: JSON.stringify(newContact)
    });
    const contact = await res.json();
    if (!res.ok) return alert(contact.message || "Contact save nahi hua");

    setLocalContacts(prev => [contact, ...prev]);
    setNewContact({ name: "", number: "" });
  }

  async function deleteContact(id) {
    const res = await fetch(`${API}/contacts/${id}`, {
      method: "DELETE", headers
    });
    if (!res.ok) return alert("Contact delete nahi hua");
    setLocalContacts(prev => prev.filter(contact => contact._id !== id));
  }

  async function saveProfile(e) {
    e.preventDefault();
    const res = await fetch(`${API}/profile`, {
      method: "PUT", headers,
      body: JSON.stringify(profile)
    });
    setProfile(await res.json());
    setProfileOpen(false);
  }

  async function createGroup(e) {
    e.preventDefault();
    if (!groupName.trim()) return;
    const res = await fetch(`${API}/groups`, {
      method: "POST", headers,
      body: JSON.stringify({ name: groupName, members: [] })
    });
    const group = await res.json();
    setGroups(prev => [group, ...prev]); setGroupName("");
  }

  async function addStatus(e) {
    e.preventDefault();
    if (!statusText.trim()) return;
    const res = await fetch(`${API}/status`, {
      method: "POST", headers,
      body: JSON.stringify({ text: statusText })
    });
    const status = await res.json();
    setStatuses(prev => [status, ...prev]); setStatusText("");
  }

  async function saveCall(number, type = "voice") {
    const res = await fetch(`${API}/calls`, {
      method: "POST", headers,
      body: JSON.stringify({ number, type })
    });
    const call = await res.json();
    setCallHistory(prev => [call, ...prev]);
  }

  async function toggleChatPref(action, active) {
    if (!selected) return;
    const res = await fetch(`${API}/chats/${selected._id}`, {
      method: "PATCH", headers,
      body: JSON.stringify({ action, active })
    });
    const prefs = await res.json();
    setProfile(prev => ({ ...prev, ...prefs }));
  }

  async function sendCallSignal(receiver, signal) {
    await fetch(`${API}/call-signal`, {
      method: "POST", headers,
      body: JSON.stringify({ receiver, signal })
    });
  }

  function createPeer(receiver) {
    const peer = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    });
    peerRef.current = peer;
    peer.onicecandidate = e => {
      if (e.candidate) sendCallSignal(receiver, { candidate: e.candidate });
    };
    peer.ontrack = e => {
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = e.streams[0];
    };
    localStreamRef.current?.getTracks().forEach(track => peer.addTrack(track, localStreamRef.current));
    return peer;
  }

  async function startVideoCall(receiver, name) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      setCallState({ receiver, name, status: "Calling..." });
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      const peer = createPeer(receiver);
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await sendCallSignal(receiver, { offer });
      saveCall(name, "video");
    } catch {
      alert("Camera/microphone permission allow karo.");
    }
  }

  async function acceptVideoCall() {
    if (!incomingCall) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      const peer = createPeer(incomingCall.sender);
      await peer.setRemoteDescription(incomingCall.offer);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await sendCallSignal(incomingCall.sender, { answer });
      setCallState({ receiver: incomingCall.sender, name: incomingCall.name, status: "Connected" });
      setIncomingCall(null);
    } catch {
      alert("Camera/microphone permission allow karo.");
    }
  }

  async function handleCallSignal(sender, signal) {
    if (signal.offer) {
      const caller = users.find(u => u._id === sender);
      setIncomingCall({ sender, name: caller?.name || "Incoming caller", offer: signal.offer });
      return;
    }
    if (!peerRef.current) return;
    if (signal.answer) {
      await peerRef.current.setRemoteDescription(signal.answer);
      setCallState(prev => prev ? { ...prev, status: "Connected" } : prev);
    }
    if (signal.candidate) {
      await peerRef.current.addIceCandidate(signal.candidate);
    }
  }

  function endVideoCall() {
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current?.getTracks().forEach(track => track.stop());
    localStreamRef.current = null;
    setCallState(null); setIncomingCall(null); setMuted(false); setCameraOff(false);
  }

  function toggleMute() {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
  }

  function toggleCamera() {
    const next = !cameraOff;
    localStreamRef.current?.getVideoTracks().forEach(track => { track.enabled = !next; });
    setCameraOff(next);
  }

  const time = (t) => new Date(t).toLocaleTimeString([], 
    { hour: "2-digit", minute: "2-digit" });

  // Individual chats and group chats stay in separate sections.
  const sortByRecent = (a, b) => {
    const ca = chats.find(c => c.userId === a._id);
    const cb = chats.find(c => c.userId === b._id);
    return (cb ? new Date(cb.time) : 0) - (ca ? new Date(ca.time) : 0);
  };
  const query = search.toLowerCase();
  const individualList = [...users, ...localContacts]
    .filter((u, index, all) => all.findIndex(item => item.name === u.name) === index)
    .filter(u => u.name.toLowerCase().includes(query))
    .sort(sortByRecent);
  const groupList = groups.filter(g => g.name.toLowerCase().includes(query)).sort(sortByRecent);

  function chatItem(u) {
    const chat = chats.find(c => c.userId === u._id);
    return (
      <div key={u._id} className="user" onClick={() => openChat(u)}>
        <div className="avatar">{u.name[0].toUpperCase()}</div>
        <div className="user-info">
          <b>{u.name}</b>
          <small>{chat ? chat.lastMessage : "Chat Shuru Karo"}</small>
        </div>
        {chat && <div className="chat-meta">
          <span className="chat-time">{time(chat.time)}</span>
          {chat.unseenCount > 0 && <span className="unseen-badge">{chat.unseenCount}</span>}
        </div>}
      </div>
    );
  }

  if (!user) return (
    <div className="auth">
      <form onSubmit={handleAuth}>
        <h1>💬 Messenger</h1>
        <h2>{isLogin ? "Login" : "Signup"}</h2>
        {!isLogin && <input placeholder="Name" required
          onChange={e => setForm({ ...form, name: e.target.value })} />}
        <input placeholder="Email" type="email" required
          onChange={e => setForm({ ...form, email: e.target.value })} />
        <input placeholder="Password" type="password" required
          onChange={e => setForm({ ...form, password: e.target.value })} />
        <button>{isLogin ? "Login" : "Signup"}</button>
        <p onClick={() => setIsLogin(!isLogin)}>
          {isLogin ? "Account Nahi Hai? Signup Karo" : "Account Hai? Login Karo"}
        </p>
      </form>
    </div>
  );

  return (
    <div className="app">
      <div className={`sidebar ${selected ? "hide" : ""}`}>
        <div className="side-head">
          <h2>Chats</h2>
          <button onClick={logout}>Logout</button>
        </div>
        <p className="me">Login: {user.name}</p>

        <div className="quick-call">
          <input aria-label="Contact number" placeholder="Contact Number"
            value={phone} onChange={e => setPhone(e.target.value)} />
          <button onClick={makeCall} aria-label="Call contact">Call</button>
        </div>

        <div className="utility-grid">
          <button onClick={() => setUtility(utility === "status" ? null : "status")}>Status</button>
          <button onClick={() => setUtility(utility === "communities" ? null : "communities")}>Communities</button>
          <button onClick={() => setUtility(utility === "calls" ? null : "calls")}>Calls</button>
          <button onClick={() => setUtility(utility === "archived" ? null : "archived")}>Archived Chats</button>
          <button onClick={() => setUtility(utility === "new-contact" ? null : "new-contact")}>New Contact</button>
          <button onClick={() => setUtility(utility === "delete-contact" ? null : "delete-contact")}>Delete Contacts</button>
          <button onClick={() => setUtility(utility === "video" ? null : "video")}>Video Call</button>
          <button onClick={() => setUtility(utility === "groups" ? null : "groups")}>Create Group</button>
          <button onClick={() => setProfileOpen(true)}>Profile</button>
          <button onClick={() => setKeypadOpen(true)}>Call Keypad</button>
        </div>

        {utility && <div className="utility-panel">
          {utility === "status" && <>
            <b>Status</b><small>Updates expire after 24 hours</small>
            <form className="status-form" onSubmit={addStatus}>
              <input placeholder="Share an update..." value={statusText}
                onChange={e => setStatusText(e.target.value)} />
              <button>Add</button>
            </form>
            {statuses.slice(0, 4).map(status => <div className="status-item" key={status._id}>
              <span>{status.text}</span><small>{time(status.time)}</small>
            </div>)}
          </>}
          {utility === "communities" && <>
            <b>Communities</b><small>Group spaces and conversations</small>
            {groups.map(group => <div className="community-row" key={group._id}>{group.name} · {group.members.length} members</div>)}
          </>}
          {utility === "calls" && <>
            <b>Recent Calls</b>
            {callHistory.length ? callHistory.slice(0, 3).map((call, i) =>
              <small key={i}>Outgoing · {call.number} · {time(call.time)}</small>
            ) : <small>No calls yet</small>}
          </>}
          {utility === "archived" && <>
            <b>Archived Chats</b><small>Archived conversations stay private here</small>
            <div className="archived-note">Use chat menu to archive a conversation</div>
          </>}
          {utility === "groups" && <>
            <b>Create Group</b><small>Start a private group conversation</small>
            <form className="status-form" onSubmit={createGroup}>
              <input placeholder="Group name" value={groupName}
                onChange={e => setGroupName(e.target.value)} />
              <button>Create</button>
            </form>
          </>}
          {utility === "new-contact" && <>
            <b>New Contact</b>
            <form className="new-contact" onSubmit={saveContact}>
              <input placeholder="Name" value={newContact.name}
                onChange={e => setNewContact({ ...newContact, name: e.target.value })} />
              <input placeholder="Phone number" value={newContact.number}
                onChange={e => setNewContact({ ...newContact, number: e.target.value })} />
              <button>Save Contact</button>
            </form>
          </>}
          {utility === "delete-contact" && <>
            <b>Delete Contacts</b><small>Select a contact to remove it permanently</small>
            {localContacts.length ? localContacts.map(contact => <div className="delete-contact" key={contact._id}>
              <span><strong>{contact.name}</strong><small>{contact.number}</small></span>
              <button onClick={() => deleteContact(contact._id)}>Delete</button>
            </div>) : <small>No saved contacts</small>}
          </>}
          {utility === "video" && <>
            <b>Video Call</b><small>Start a video call with a number</small>
            <form className="status-form" onSubmit={e => {
              e.preventDefault();
              if (!phone.trim()) return;
              saveCall(phone, "video");
              setPhone("");
            }}>
              <input placeholder="Contact number" value={phone}
                onChange={e => setPhone(e.target.value)} />
              <button>Start</button>
            </form>
          </>}
        </div>}

        {localContacts.length > 0 && <div className="saved-contacts">
          <b>Saved Contacts</b>
          {localContacts.map(contact => <div className="saved-contact" key={contact._id || contact.number}>
            <span className="contact-avatar">{contact.name[0].toUpperCase()}</span>
            <div><strong>{contact.name}</strong><small>{contact.number}</small></div>
          </div>)}
        </div>}

        <form className="search-box" onSubmit={searchUsers}>
          <input className="search" placeholder="Search Users..."
            value={search} onChange={e => setSearch(e.target.value)} />
          <button type="submit">Search</button>
        </form>
        <div className="chat-section">
          <div className="section-title"><b>Individual Chats</b><small>{individualList.length}</small></div>
          {individualList.length ? individualList.map(chatItem) :
            <div className="section-empty">No individual chats found</div>}
        </div>

        <div className="chat-section">
          <div className="section-title"><b>Groups</b><small>{groupList.length}</small></div>
          {groupList.length ? groupList.map(chatItem) :
            <div className="section-empty">No groups yet</div>}
        </div>
      </div>

      <div className={`chat ${selected ? "show" : ""}`}>
        {selected ? <>
          <div className="chat-head">
            <button className="back" onClick={() => setSelected(null)}>←</button>
            <div className="avatar">{selected.name[0].toUpperCase()}</div>
            <b>{selected.name}</b>
            <button className="chat-action" onClick={() => toggleChatPref("pin", true)}>Pin</button>
            <button className="chat-action" onClick={() => toggleChatPref("archive", true)}>Archive</button>
            <button className="chat-action" onClick={() => startVideoCall(selected._id, selected.name)}>Video Call</button>
            <button className={`ai-toggle ${aiAutoReply ? "active" : ""}`}
              onClick={() => setAiAutoReply(prev => !prev)}>
              AI {aiAutoReply ? "ON" : "OFF"}
            </button>
          </div>
          <div className="messages">
            {messages.map(m => (
              <div key={m._id} className={m.sender === user.id ? "msg mine" : "msg"}>
                {m.replyTo && <div className="reply-preview">Replying to message</div>}
                {m.type === "voice" ? <div className="voice-message">
                  <span className="voice-icon">●</span>
                  <audio controls src={m.audio} />
                  <small>{m.duration || 0}s</small>
                </div> : m.type === "image" ? <img className="media-image" src={m.media} alt={m.mediaName || "Image"} />
                  : m.type === "file" ? <a className="file-link" href={m.media} download={m.mediaName}>Download {m.mediaName}</a>
                  : <span>{m.deleted ? "This message was deleted" : m.text}</span>}
                <small>{time(m.time)} {m.edited && " · edited"}
                  {m.sender === user.id && (m.seen ? " ✓✓ Seen" : " ✓ Sent")}
                </small>
                {!m.deleted && <div className="message-actions">
                  <button onClick={() => messageAction(m, "reply")}>Reply</button>
                  {m.sender === user.id && <button onClick={() => messageAction(m, "edit")}>Edit</button>}
                  {m.sender === user.id && <button onClick={() => messageAction(m, "delete")}>Delete</button>}
                </div>}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
          {typing && <div className="typing">Typing...</div>}
          {replyTo && <div className="reply-bar">Replying to: {replyTo.text}<button onClick={() => setReplyTo(null)}>×</button></div>}
          {editing && <div className="reply-bar">Editing message<button onClick={() => { setEditing(null); setText(""); }}>×</button></div>}
          <form className="send" onSubmit={sendMessage}>
            <input ref={mediaRef} type="file" accept="image/*,.pdf,.zip,.txt" hidden
              onChange={handleMedia} />
            <button type="button" className="attach-button" onClick={() => mediaRef.current?.click()}>+</button>
            <input placeholder="Message Likho..." value={text}
              onChange={e => handleTyping(e.target.value)} />
            <button type="button" className={`voice-button ${isRecording ? "recording" : ""}`}
              onClick={isRecording ? stopVoiceRecording : startVoiceRecording}>
              {isRecording ? `Stop ${recordingSeconds}s` : "Voice"}
            </button>
            <button>{editing ? "Save" : "Send"}</button>
          </form>
        </> : <div className="empty">👈 Kisi User Par Click Karo</div>}
      </div>

      {notificationToast && <div className="message-notification">
        <div className="notification-avatar">{notificationToast.senderName[0].toUpperCase()}</div>
        <div><b>{notificationToast.senderName}</b><small>{notificationToast.text}</small></div>
        <button onClick={() => setNotificationToast(null)} aria-label="Close notification">×</button>
      </div>}

      {incomingCall && !callState && <div className="incoming-call">
        <div className="incoming-avatar">{incomingCall.name[0].toUpperCase()}</div>
        <b>{incomingCall.name}</b>
        <small>Incoming video call...</small>
        <div>
          <button className="accept-call" onClick={acceptVideoCall}>Accept</button>
          <button className="reject-call" onClick={() => setIncomingCall(null)}>Reject</button>
        </div>
      </div>}

      {callState && <div className="video-call-overlay">
        <div className="video-call-head">
          <div><b>{callState.name}</b><small>{callState.status}</small></div>
          <button onClick={endVideoCall}>×</button>
        </div>
        <div className="video-stage">
          <video ref={remoteVideoRef} autoPlay playsInline />
          <video ref={localVideoRef} autoPlay muted playsInline />
        </div>
        <div className="call-controls">
          <button className={muted ? "active" : ""} onClick={toggleMute}>{muted ? "Unmute" : "Mute"}</button>
          <button className={cameraOff ? "active" : ""} onClick={toggleCamera}>{cameraOff ? "Camera On" : "Camera Off"}</button>
          <button className="end-call" onClick={endVideoCall}>End Call</button>
        </div>
      </div>}

      {profileOpen && profile && <div className="keypad-backdrop" onClick={() => setProfileOpen(false)}>
        <form className="profile-modal" onClick={e => e.stopPropagation()} onSubmit={saveProfile}>
          <div className="keypad-head"><b>Profile & Settings</b>
            <button type="button" onClick={() => setProfileOpen(false)}>×</button></div>
          <input placeholder="Name" value={profile.name || ""}
            onChange={e => setProfile({ ...profile, name: e.target.value })} />
          <input placeholder="About" value={profile.about || ""}
            onChange={e => setProfile({ ...profile, about: e.target.value })} />
          <input placeholder="Avatar URL" value={profile.avatar || ""}
            onChange={e => setProfile({ ...profile, avatar: e.target.value })} />
          <button>Save Profile</button>
        </form>
      </div>}

      {keypadOpen && <div className="keypad-backdrop" onClick={() => setKeypadOpen(false)}>
        <div className="keypad" onClick={e => e.stopPropagation()}>
          <div className="keypad-head">
            <b>Call Keypad</b>
            <button onClick={() => setKeypadOpen(false)} aria-label="Close keypad">×</button>
          </div>
          <input aria-label="Phone number" placeholder="Enter number"
            value={phone} onChange={e => setPhone(e.target.value)} />
          <div className="keypad-grid">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map(key =>
              <button key={key} onClick={() => setPhone(prev => prev + key)}>{key}</button>
            )}
          </div>
          <button className="keypad-call" onClick={makeCall}>Call</button>
        </div>
      </div>}
    </div>
  );
}