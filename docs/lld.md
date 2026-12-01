# Low-level design (LLD)

This document gives the internal design of the backend and the frontend.
For the system overview, read [hld.md](hld.md) first.

## 1. Backend

### 1.1 Components (C4 level 3)

```mermaid
flowchart TB
    req(["HTTP request"]) --> express

    subgraph backend["backend/"]
        express["server.js<br/>Express app, middleware, route mount"]
        mw["middlewares/protectRoute.js<br/>Checks JWT cookie, sets req.user"]

        subgraph routes["routes/"]
            ur["userRoutes.js"]
            pr["postRoutes.js"]
            mr["messageRoutes.js"]
        end

        subgraph controllers["controllers/"]
            uc["userController.js"]
            pc["postController.js"]
            mc["messageController.js"]
        end

        subgraph models["models/"]
            um["User"]
            pm["Post"]
            cm["Conversation"]
            msm["Message"]
        end

        sock["socket/socket.js<br/>io, userSocketMap"]
        jwt["utils/helpers/<br/>generateTokenAndSetCookie.js"]
        db["db/connectDB.js"]
        cron["cron/cron.js"]
    end

    express --> ur & pr & mr
    ur & pr & mr -. "protected routes" .-> mw
    ur --> uc
    pr --> pc
    mr --> mc
    uc --> um & pm
    uc --> jwt
    pc --> pm & um
    mc --> cm & msm
    mc -- "getRecipientSocketId, io.emit" --> sock
    sock --> msm & cm
    express --> db & cron
```

### 1.2 Request pipeline

Each HTTP request goes through these steps:

1. `express.json` parses the body. The limit is 50 MB (for Base64 images).
2. `cookieParser` reads the `jwt` cookie.
3. The router finds the route.
4. For a protected route, `protectRoute` verifies the JWT. It loads the user (without the password) into `req.user`.
5. The controller applies the business rules and calls the Mongoose models.
6. The controller sends a JSON response.

### 1.3 Module responsibilities

| File | Responsibility |
|------|---------------|
| `server.js` | Loads `.env`. Configures Cloudinary. Mounts middleware and routes. Connects to MongoDB. Starts the cron job and the HTTP server. |
| `socket/socket.js` | Makes the Express app, the HTTP server and the Socket.io server. Keeps `userSocketMap`. Handles socket events. |
| `middlewares/protectRoute.js` | Authentication. Rejects requests without a cookie (401). |
| `controllers/userController.js` | Sign up, log in, log out, profile, follow, update, suggestions, freeze. |
| `controllers/postController.js` | Create, read, delete, like, reply, feed, posts of a user. |
| `controllers/messageController.js` | Send a message, get messages, get conversations. |
| `utils/helpers/generateTokenAndSetCookie.js` | Signs a JWT (`{ userId }`, 15 days). Sets it as an `httpOnly`, `sameSite=strict` cookie. |
| `utils/helpers/ensureChatBotExists.js` | Makes a "chatbot" user if it does not exist. Not active (the call in `server.js` is a comment). |
| `db/connectDB.js` | Connects Mongoose. Stops the process if the connection fails. |
| `cron/cron.js` | Sends a GET request to the public URL every 14 minutes. |

### 1.4 Error handling

All controllers use the same pattern:

| Status | When |
|--------|------|
| `400` | The input is not valid, or the user cannot do the action (for example, follow yourself). |
| `401` | There is no cookie, or the user is not the owner of the post. |
| `404` | The user, post or conversation does not exist. |
| `500` | Any other error. The body is `{ "error": "<message>" }`. |

The error body is `{ "error": "..." }`. The `protectRoute` middleware is different. It uses `{ "message": "..." }`.

## 2. Data model

### 2.1 Entity-relationship diagram

```mermaid
erDiagram
    USER ||--o{ POST : "publishes"
    USER }o--o{ USER : "follows"
    USER }o--o{ POST : "likes"
    POST ||--o{ REPLY : "contains (embedded)"
    USER ||--o{ REPLY : "writes"
    USER }o--o{ CONVERSATION : "participates in"
    CONVERSATION ||--o{ MESSAGE : "contains"
    USER ||--o{ MESSAGE : "sends"

    USER {
        ObjectId _id PK
        string name
        string username UK
        string email UK
        string password "bcrypt hash, min 6"
        string profilePic "Cloudinary URL"
        string_array followers "user IDs as text"
        string_array following "user IDs as text"
        string bio
        boolean isFrozen
        boolean isBot
        date createdAt
        date updatedAt
    }

    POST {
        ObjectId _id PK
        ObjectId postedBy FK
        string text "max 500"
        string img "Cloudinary URL"
        ObjectId_array likes "user IDs"
        date createdAt
        date updatedAt
    }

    REPLY {
        ObjectId _id PK
        ObjectId userId FK
        string text
        string userProfilePic "copy"
        string username "copy"
    }

    CONVERSATION {
        ObjectId _id PK
        ObjectId_array participants "2 user IDs"
        string lastMessage_text
        ObjectId lastMessage_sender
        boolean lastMessage_seen
        date createdAt
        date updatedAt
    }

    MESSAGE {
        ObjectId _id PK
        ObjectId conversationId FK
        ObjectId sender FK
        string text
        string img "Cloudinary URL"
        boolean seen
        date createdAt
        date updatedAt
    }
```

### 2.2 Data model notes

- **Replies** are embedded in the post document. They are not a separate collection.
- A reply keeps a **copy** of `username` and `userProfilePic`. When a user updates the profile, `updateUser` updates all these copies.
- `followers` and `following` keep IDs as **strings**. `likes` and `participants` keep IDs as **ObjectIds**. Be careful when you compare them.
- A conversation keeps a copy of the last message (`lastMessage`). The chat list uses it, so the list does not load all messages.
- There are no custom indexes. MongoDB makes indexes only for `_id`, `username` and `email`.

## 3. Authentication and authorization

```mermaid
stateDiagram-v2
    [*] --> LoggedOut
    LoggedOut --> LoggedIn: signup or login<br/>(cookie set, user in localStorage)
    LoggedIn --> LoggedOut: logout<br/>(cookie cleared, localStorage cleared)
    LoggedIn --> Frozen: PUT /users/freeze<br/>(frontend then logs out)
    Frozen --> LoggedIn: login<br/>(isFrozen set to false)
    LoggedIn --> LoggedOut: cookie expires (15 days)
```

Authorization rules in the controllers:

| Action | Rule |
|--------|------|
| Create a post | `postedBy` must be the logged-in user. |
| Delete a post | Only the author can delete it. |
| Update a profile | `:id` must be the logged-in user. |
| Follow | A user cannot follow himself or herself. |
| Get a profile, a post or the posts of a user | Public. No login is necessary. |

## 4. Real-time design (Socket.io)

### 4.1 Connection

1. The frontend opens a socket to the page origin (`io("/")`) with `?userId=<id>` in the query. In development, the Vite proxy sends `/socket.io` to port 5000.
2. The server adds `userId → socket.id` to `userSocketMap`.
3. The server sends `getOnlineUsers` to all sockets.
4. When a socket disconnects, the server removes the user and sends `getOnlineUsers` again.

A user has only one entry in the map. If the user opens a second tab, the second tab replaces the first one.

### 4.2 Events

| Event | Direction | Payload | Purpose |
|-------|-----------|---------|---------|
| `getOnlineUsers` | server → all clients | `string[]` (user IDs) | Shows the online indicator in the chat list. |
| `newMessage` | server → recipient | `Message` document | Adds the message to the open chat and updates the chat list. |
| `markMessagesAsSeen` | client → server | `{ conversationId, userId }` | The reader tells the server that the messages are read. `userId` is the **other** user. |
| `messagesSeen` | server → other user | `{ conversationId }` | Shows the "seen" tick for the sender. |

## 5. Frontend

### 5.1 Structure

```mermaid
flowchart TB
    main["main.jsx<br/>RecoilRoot → BrowserRouter →<br/>ChakraProvider → SocketContextProvider"]
    app["App.jsx<br/>Header, Routes, AiButton"]

    main --> app

    app --> home["HomePage<br/>/"]
    app --> auth["AuthPage<br/>/auth"]
    app --> userp["UserPage + CreatePost<br/>/:username"]
    app --> postp["PostPage<br/>/:username/post/:pid"]
    app --> chat["ChatPage<br/>/chat"]
    app --> upd["UpdateProfilePage<br/>/update"]
    app --> set["SettingsPage<br/>/settings"]

    home --> post["Post → Actions"]
    home --> sug["SuggestedUsers → SuggestedUser"]
    auth --> login["LoginCard / SignupCard"]
    userp --> uh["UserHeader"]
    userp --> up["Post"]
    postp --> act["Actions, Comment"]
    chat --> conv["Conversation (list)"]
    chat --> mcont["MessageContainer → Message, MessageInput"]
```

### 5.2 Routes

| Path | Page | Login necessary |
|------|------|-----------------|
| `/` | `HomePage` (feed and suggested users) | Yes. Otherwise it goes to `/auth`. |
| `/auth` | `AuthPage` (login or sign-up card) | No. A logged-in user goes to `/`. |
| `/:username` | `UserPage`, and `CreatePost` if logged in | No |
| `/:username/post/:pid` | `PostPage` (post and replies) | No |
| `/chat` | `ChatPage` | Yes |
| `/update` | `UpdateProfilePage` | Yes |
| `/settings` | `SettingsPage` (freeze account) | Yes |

### 5.3 Global state (Recoil atoms)

| Atom | File | Content |
|------|------|---------|
| `userAtom` | `atoms/userAtom.js` | The logged-in user. The first value comes from `localStorage["user-threads"]`. |
| `authScreenAtom` | `atoms/authAtom.js` | `"login"` or `"signup"`. Selects the card on `/auth`. |
| `postsAtom` | `atoms/postsAtom.js` | The posts on the current page (feed or profile). |
| `conversationsAtom` | `atoms/messagesAtom.js` | The chat list. |
| `selectedConversationAtom` | `atoms/messagesAtom.js` | The open chat: `_id`, `userId`, `username`, `userProfilePic`, and `mock`. |

`SocketContext` keeps the socket and `onlineUsers`. It makes a new socket when the user ID changes.

### 5.4 Custom hooks

| Hook | Purpose |
|------|---------|
| `useGetUserProfile` | Loads the profile from the `:username` URL parameter. |
| `useFollowUnfollow` | Calls the follow endpoint and updates the local follower list. |
| `useLogout` | Calls the logout endpoint and clears `localStorage` and `userAtom`. |
| `usePreviewImg` | Reads an image file as a Base64 data URL for preview and upload. |
| `useShowToast` | Shows a Chakra UI toast. |

### 5.5 API calls

The components call `fetch("/api/...")` directly. There is no shared API client.
The browser sends the cookie automatically, because the request goes to the same origin.
The components check `data.error` to find a failure. They do not check the HTTP status.

### 5.6 New chat ("mock" conversation)

A conversation exists in the database only after the first message.
When a user searches for a new person in `ChatPage`, the frontend adds a **mock** conversation to the list (`mock: true`, `_id = Date.now()`).
`MessageContainer` does not load messages for a mock conversation.
The first `POST /api/messages` makes the real conversation in the database.
