# 📹 VirtualConnect — Full-Stack Video Conferencing App

Built by **Mohammed Ehab** | React + Node.js + WebRTC + Socket.io + PostgreSQL

---

## 🚀 Features

| Feature | Status |
|---|---|
| 🎥 Real-time video calls (WebRTC P2P) | ✅ |
| 🎤 Audio with mute/unmute | ✅ |
| 📹 Camera on/off toggle | ✅ |
| 🖥️ Screen sharing | ✅ |
| 💬 Live in-meeting chat | ✅ |
| 📋 Meeting history | ✅ |
| 🔒 JWT authentication | ✅ |
| 👥 Multi-participant rooms | ✅ |
| 🔗 Shareable room codes | ✅ |

---

## 🗂️ Project Structure

```
VirtualConnect/
├── backend/
│   ├── src/
│   │   ├── server.js              # Express + Socket.io server
│   │   ├── config/database.js     # PostgreSQL connection
│   │   ├── controllers/
│   │   │   ├── authController.js  # Register / Login / Profile
│   │   │   └── meetingController.js # Create / Join / End / History
│   │   ├── middleware/auth.js     # JWT middleware
│   │   ├── routes/
│   │   │   ├── auth.js
│   │   │   └── meetings.js
│   │   └── socket/socketHandler.js # WebRTC signaling + Chat
│   ├── database.sql               # PostgreSQL schema
│   ├── .env.example
│   └── package.json
│
└── frontend/
    ├── public/index.html
    ├── src/
    │   ├── App.js                 # Routes + Auth wrapper
    │   ├── context/AuthContext.js # Global auth state
    │   ├── services/api.js        # All API calls
    │   ├── hooks/
    │   │   ├── useWebRTC.js       # WebRTC logic hook
    │   │   └── useSocket.js       # Socket.io hook
    │   ├── components/Navbar.js
    │   └── pages/
    │       ├── LandingPage.js     # Home / marketing page
    │       ├── LoginRegister.js   # Auth page
    │       ├── Dashboard.js       # Create / Join meeting
    │       ├── ConferenceRoom.js  # 🎥 Main video room
    │       └── MeetingHistory.js  # Past meetings
    └── package.json
```

---

## ⚙️ Setup & Running

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- A modern browser (Chrome recommended for WebRTC)

---

### Step 1 — Database Setup

Open PostgreSQL and run:

```sql
CREATE DATABASE virtual_connect;
\c virtual_connect
```

Then run all SQL from `backend/database.sql` to create the tables.

---

### Step 2 — Backend Setup

```bash
cd backend
npm install
```

Copy the env file and fill it in:
```bash
cp .env.example .env
```

Edit `.env`:
```
PORT=5000
JWT_SECRET=some_long_random_secret_string
DB_HOST=localhost
DB_PORT=5432
DB_NAME=virtual_connect
DB_USER=postgres
DB_PASSWORD=YOUR_POSTGRES_PASSWORD
CLIENT_URL=http://localhost:3000
```

Start the backend:
```bash
npm start
```

You should see:
```
🚀 Virtual Connect Server Running
📡 Port: 5000
⚡ Socket.IO ready for WebRTC signaling
```

---

### Step 3 — Frontend Setup

```bash
cd frontend
npm install
npm start
```

The app opens at **http://localhost:3000**

---

## 🎥 How to Use

1. **Register** an account on the Register tab
2. **Create a meeting** — give it a title, click Start Meeting
3. **Share the room code** (e.g. `A3F2BC1D`) with teammates
4. They go to **Join Meeting**, paste the code, and join
5. Inside the room:
   - 🎤 Mute/unmute mic
   - 📹 Toggle camera
   - 🖥️ Share your screen
   - 💬 Open chat sidebar to message participants
6. **Leave** when done — meeting saved to history
7. View **Meeting History** to see past meetings

---

## 🔧 Tech Stack Explained

### WebRTC Flow
```
User A joins → creates RTCPeerConnection
User B joins → Server signals both
A creates Offer → sends via Socket.io to B
B creates Answer → sends back to A
ICE candidates exchanged → P2P video established ✅
```

### Socket.io Events
| Event | Direction | Purpose |
|---|---|---|
| `join-room` | Client → Server | User joins a room |
| `room-participants` | Server → Client | List of current users |
| `user-joined` | Server → Client | New user notification |
| `webrtc-offer` | Client → Server → Client | WebRTC offer relay |
| `webrtc-answer` | Client → Server → Client | WebRTC answer relay |
| `ice-candidate` | Client → Server → Client | ICE candidate relay |
| `toggle-mute` | Client → Server → Room | Mute state change |
| `toggle-video` | Client → Server → Room | Video state change |
| `toggle-screen-share` | Client → Server → Room | Screen share state |
| `send-message` | Client → Server → Room | Chat message |
| `new-message` | Server → Room | Broadcast chat message |
| `user-left` | Server → Room | User disconnect notification |

### API Endpoints
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /api/auth/register | ❌ | Create account |
| POST | /api/auth/login | ❌ | Login → get JWT |
| GET | /api/auth/profile | ✅ | Get user profile |
| POST | /api/meetings/create | ✅ | Create meeting room |
| GET | /api/meetings/:roomId | ✅ | Get meeting info |
| PUT | /api/meetings/:roomId/end | ✅ | End meeting (host only) |
| GET | /api/meetings/history | ✅ | User's meeting history |
| GET | /api/meetings/:roomId/chat | ✅ | Get chat history |

---

## 🎨 Design
- Dark theme with cyan/teal accents
- Fully responsive layout
- WebRTC video grid adapts to participant count (1/2/4/6)
- Slide-in chat panel with unread count badge
- Meeting duration timer

---

## 🚀 For Your Resume / Portfolio

**Project:** VirtualConnect — Real-Time Video Conferencing Web App  
**Stack:** React.js, Node.js, Express.js, Socket.io, WebRTC, PostgreSQL  
**Features:** P2P video/audio, in-meeting chat, screen sharing, JWT auth, meeting history  
**Concepts:** WebRTC signaling server, ICE candidate relay, peer connections, real-time bidirectional events

---

*Built as part of Mohammed Ehab's portfolio — 2024*
