# High-level design (HLD)

## 1. Purpose

Knowtify is a social web application for a college.
Staff, senior students and batch-mates use it to:

- Publish posts (notifications about events and activities).
- Upvote ("like") posts.
- Discuss a post in its reply section.
- Follow other users and see their posts in a feed.
- Send direct messages in real time.

## 2. System context (C4 level 1)

This diagram shows Knowtify, its users and the external systems.

```mermaid
flowchart LR
    user(["College user<br/>(staff, senior, student)"])
    knowtify["<b>Knowtify</b><br/>Posts, feed, replies,<br/>likes and chat"]
    mongo[("MongoDB Atlas<br/>Stores users, posts,<br/>conversations, messages")]
    cloud["Cloudinary<br/>Stores and serves images"]
    render["Render (hosting)<br/>Runs the backend"]

    user -- "Uses (browser)" --> knowtify
    knowtify -- "Reads and writes data" --> mongo
    knowtify -- "Uploads and deletes images" --> cloud
    user -. "Downloads images (HTTPS URL)" .-> cloud
    knowtify -. "Is hosted on" .-> render
```

## 3. Containers (C4 level 2)

A container is a part of the system that runs on its own.

```mermaid
flowchart TB
    user(["College user"])

    subgraph browser["Web browser"]
        spa["<b>Frontend (SPA)</b><br/>React 18, Vite, Chakra UI,<br/>Recoil, React Router"]
    end

    subgraph server["Node.js process"]
        api["<b>REST API</b><br/>Express 4<br/>/api/users, /api/posts, /api/messages"]
        ws["<b>Real-time server</b><br/>Socket.io 4<br/>online users, new messages,<br/>read receipts"]
        cron["<b>Cron job</b><br/>Pings the public URL<br/>every 14 minutes"]
    end

    db[("MongoDB<br/>Mongoose 7")]
    cdn["Cloudinary"]

    user --> spa
    spa -- "HTTPS + JSON<br/>JWT in cookie" --> api
    spa <-- "WebSocket" --> ws
    api -- "Mongoose" --> db
    ws -- "Mongoose" --> db
    api -- "Upload SDK" --> cdn
    api -- "Emits events" --> ws
```

### Container responsibilities

| Container | Technology | Responsibility |
|-----------|-----------|----------------|
| Frontend | React, Vite, Chakra UI, Recoil | Shows the UI. Keeps the logged-in user in `localStorage`. Calls the REST API. Keeps one socket open. |
| REST API | Node.js, Express | Validates requests. Applies the business rules. Reads and writes the database. Uploads images. |
| Real-time server | Socket.io | Keeps a map of online users. Sends new messages and read receipts to the correct browser. |
| Cron job | `cron` package | Sends a GET request every 14 minutes. This stops the free Render server from sleeping. |
| Database | MongoDB with Mongoose | Stores four collections: users, posts, conversations and messages. |
| Image storage | Cloudinary | Stores post images, chat images and profile pictures. |

The REST API and the real-time server use **one** HTTP server and **one** port.

## 4. Technology stack

| Layer | Technology |
|-------|-----------|
| UI | React 18, Chakra UI 2, React Icons, Framer Motion |
| Routing (client) | React Router 6 |
| Client state | Recoil |
| Build tool | Vite 6 |
| Server | Node.js (ES modules), Express 4 |
| Real time | Socket.io 4 (server and client) |
| Database | MongoDB, Mongoose 7 |
| Authentication | JSON Web Token (`jsonwebtoken`), `bcryptjs` password hash |
| Images | Cloudinary |
| Hosting | Backend on Render. Frontend on Render (same server) or Vercel (`vercel.json`). |

## 5. Deployment view

```mermaid
flowchart LR
    subgraph client["User device"]
        b["Browser"]
    end

    subgraph render["Render web service"]
        node["Node.js process<br/>backend/server.js<br/>+ static files from frontend/dist"]
    end

    subgraph atlas["MongoDB Atlas"]
        db[("Database")]
    end

    subgraph cl["Cloudinary"]
        img["Image CDN"]
    end

    b -- "HTTPS :443" --> node
    b -- "WSS :443" --> node
    node -- "mongodb+srv" --> db
    node -- "HTTPS" --> img
    b -- "HTTPS (image URLs)" --> img
```

In production, one Node.js process serves the API, the socket and the frontend files.
Thus, the browser uses one origin and the cookie works without CORS.

## 6. Main flows

| Flow | Short description | Details |
|------|------------------|---------|
| Sign up and log in | The backend makes a JWT and puts it in an `httpOnly` cookie. The frontend keeps the user object in `localStorage`. | [api.md §4.1](api.md#41-sign-up-and-log-in) |
| Protected request | The `protectRoute` middleware reads the cookie and finds the user. | [api.md §4.2](api.md#42-protected-request) |
| Create a post | The backend uploads the image to Cloudinary and saves the post. | [api.md §4.3](api.md#43-create-a-post-with-an-image) |
| Feed | The backend returns posts from followed users, newest first. | [api.md §4.4](api.md#44-load-the-feed) |
| Like and reply | The backend adds or removes the user ID in `likes`, or adds a reply. | [api.md §4.5](api.md#45-like-and-reply) |
| Chat | The backend saves the message and sends it to the recipient socket. | [api.md §4.7](api.md#47-send-a-chat-message-real-time) |

## 7. Design decisions

| # | Decision | Reason | Result |
|---|----------|--------|--------|
| D1 | Use a monolith: one Node.js process for API, socket and static files. | The project is small. One process is easy to deploy on a free host. | One origin. No CORS in production. Horizontal scaling is not possible without changes (see D4). |
| D2 | Keep the JWT in an `httpOnly`, `sameSite=strict` cookie. | JavaScript cannot read the token. This decreases the XSS risk. | The frontend cannot read the token. It keeps a copy of the user object in `localStorage` for the UI only. |
| D3 | Embed replies and likes in the post document. | One query gets a post and its discussion. | A very popular post makes a large document (MongoDB limit: 16 MB). |
| D4 | Keep the online-user map in process memory. | Simple. No Redis is necessary. | It works only with one server instance. |
| D5 | Send images as Base64 data URLs in JSON. | Simple frontend code. No multipart upload. | Requests are large. The JSON limit is 50 MB. |
| D6 | Use MongoDB with Mongoose. | Flexible schema. Free tier on MongoDB Atlas. | No database transactions are used. |

## 8. Quality attributes

| Attribute | Current state |
|-----------|---------------|
| Security | Passwords use bcrypt (10 salt rounds). JWT expires after 15 days. No rate limit. No input sanitization library. |
| Performance | Chat uses WebSockets, so delivery is fast. There is no pagination on the feed, posts or messages. |
| Availability | One instance. The cron job keeps the free host awake. |
| Scalability | Limited by D4. |
| Observability | `console.log` only. |
