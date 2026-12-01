# API reference

All endpoints use the prefix `/api`. All bodies are JSON.
"Auth" means that the request must have a valid `jwt` cookie (see `protectRoute`).

## 1. Users — `/api/users`

| Method | Path | Auth | Body | Success response |
|--------|------|------|------|------------------|
| GET | `/profile/:query` | No | — | `200` User (no password). `:query` is a username or a user ID. |
| GET | `/suggested` | Yes | — | `200` Up to 4 random users that you do not follow. |
| POST | `/signup` | No | `name, email, username, password` | `201` User summary. Sets the `jwt` cookie. |
| POST | `/login` | No | `username, password` | `200` User summary. Sets the `jwt` cookie. Unfreezes a frozen account. |
| POST | `/logout` | No | — | `200` `{ message }`. Clears the cookie. |
| POST | `/follow/:id` | Yes | — | `200` `{ message }`. Follows the user, or unfollows if you already follow. |
| PUT | `/update/:id` | Yes | `name?, email?, username?, password?, bio?, profilePic?` (Base64) | `200` Updated user. |
| PUT | `/freeze` | Yes | — | `200` `{ success: true }` |

## 2. Posts — `/api/posts`

| Method | Path | Auth | Body | Success response |
|--------|------|------|------|------------------|
| GET | `/feed` | Yes | — | `200` Posts of the users that you follow, newest first. |
| GET | `/:id` | No | — | `200` Post |
| GET | `/user/:username` | No | — | `200` Posts of the user, newest first. |
| POST | `/create` | Yes | `postedBy, text, img?` (Base64) | `201` Post. `text` max 500 characters. |
| DELETE | `/:id` | Yes | — | `200` `{ message }`. Author only. Deletes the image from Cloudinary. |
| PUT | `/like/:id` | Yes | — | `200` `{ message }`. Likes, or unlikes if you already like it. |
| PUT | `/reply/:id` | Yes | `text` | `200` The new reply. |

## 3. Messages — `/api/messages`

| Method | Path | Auth | Body | Success response |
|--------|------|------|------|------------------|
| GET | `/conversations` | Yes | — | `200` Conversations of the user. `participants` contains only the **other** user. |
| GET | `/:otherUserId` | Yes | — | `200` Messages with that user, oldest first. `404` if no conversation exists. |
| POST | `/` | Yes | `recipientId, message, img?` (Base64) | `201` Message. Also emits `newMessage` to the recipient. |

## 4. Sequence diagrams

The diagrams show the main runtime flows. They use these participants:

- **UI**: the React frontend in the browser.
- **API**: the Express routes and controllers.
- **Auth**: the `protectRoute` middleware.
- **DB**: MongoDB, through Mongoose.
- **CDN**: Cloudinary.
- **IO**: the Socket.io server.

### 4.1 Sign up and log in

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant UI as Frontend
    participant API as userController
    participant DB as MongoDB

    U->>UI: Enter username and password
    UI->>API: POST /api/users/login {username, password}
    API->>DB: User.findOne({ username })
    DB-->>API: user (or null)
    API->>API: bcrypt.compare(password, hash)
    alt user not found or password wrong
        API-->>UI: 400 { error: "Invalid username or password" }
        UI-->>U: Show error toast
    else password correct
        opt user.isFrozen
            API->>DB: save isFrozen = false
        end
        API->>API: jwt.sign({ userId }, 15 days)
        API-->>UI: 200 user summary + Set-Cookie: jwt (httpOnly)
        UI->>UI: localStorage["user-threads"] = user<br/>setUser(userAtom)
        UI-->>U: Go to "/" (feed)
    end
```

Sign up is almost the same. The differences:

1. The API checks that no user has the same email or username (`400` if one exists).
2. The API hashes the password with bcrypt (10 salt rounds) and saves the new user.
3. The API returns `201`.

### 4.2 Protected request

All endpoints with "Auth: Yes" go through this flow first.

```mermaid
sequenceDiagram
    autonumber
    participant UI as Frontend
    participant Auth as protectRoute
    participant DB as MongoDB
    participant C as Controller

    UI->>Auth: Request + Cookie: jwt
    alt no cookie
        Auth-->>UI: 401 { message: "Unauthorized" }
    else cookie present
        Auth->>Auth: jwt.verify(token, JWT_SECRET)
        alt token not valid or expired
            Auth-->>UI: 500 { message }
        else token valid
            Auth->>DB: User.findById(userId).select("-password")
            DB-->>Auth: user
            Auth->>C: next() with req.user
            C-->>UI: Response
        end
    end
```

### 4.3 Create a post with an image

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant UI as CreatePost
    participant API as postController
    participant DB as MongoDB
    participant CDN as Cloudinary

    U->>UI: Type text, select image
    UI->>UI: usePreviewImg reads file as Base64
    U->>UI: Click "Post"
    UI->>API: POST /api/posts/create {postedBy, text, img}
    Note over API: protectRoute runs first (§4.2)
    API->>DB: User.findById(postedBy)
    alt postedBy is not req.user
        API-->>UI: 401 Unauthorized to create post
    else text longer than 500
        API-->>UI: 400
    else valid
        opt img present
            API->>CDN: uploader.upload(img)
            CDN-->>API: secure_url
        end
        API->>DB: new Post({postedBy, text, img}).save()
        DB-->>API: post
        API-->>UI: 201 post
        UI->>UI: Add post to postsAtom (if on own profile)
    end
```

### 4.4 Load the feed

```mermaid
sequenceDiagram
    autonumber
    participant UI as HomePage
    participant API as postController
    participant DB as MongoDB

    UI->>API: GET /api/posts/feed
    Note over API: protectRoute runs first (§4.2)
    API->>DB: User.findById(req.user._id)
    DB-->>API: user.following
    API->>DB: Post.find({ postedBy: { $in: following } })<br/>.sort({ createdAt: -1 })
    DB-->>API: posts
    API-->>UI: 200 posts
    loop for each post
        UI->>API: GET /api/users/profile/:postedBy
        API-->>UI: author (name, avatar)
    end
```

The feed does not show the posts of the current user. It has no pagination.
The frontend makes one extra request for each post to get the author.

### 4.5 Like and reply

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant UI as Actions
    participant API as postController
    participant DB as MongoDB

    U->>UI: Click like
    UI->>API: PUT /api/posts/like/:id
    API->>DB: Post.findById(id)
    alt user ID in post.likes
        API->>DB: $pull likes userId
        API-->>UI: 200 "Post unliked"
    else not liked
        API->>DB: push userId, save
        API-->>UI: 200 "Post liked"
    end
    UI->>UI: Update likes in postsAtom

    U->>UI: Write reply and submit
    UI->>API: PUT /api/posts/reply/:id {text}
    API->>DB: post.replies.push({userId, text, username, userProfilePic})
    API-->>UI: 200 reply
    UI->>UI: Add reply to post in postsAtom
```

### 4.6 Follow a user

```mermaid
sequenceDiagram
    autonumber
    participant UI as useFollowUnfollow
    participant API as userController
    participant DB as MongoDB

    UI->>API: POST /api/users/follow/:id
    API->>DB: findById(id), findById(req.user._id)
    alt id is the current user
        API-->>UI: 400 cannot follow yourself
    else already following
        API->>DB: target.followers $pull me
        API->>DB: me.following $pull target
        API-->>UI: 200 "unfollowed"
    else not following
        API->>DB: target.followers $push me
        API->>DB: me.following $push target
        API-->>UI: 200 "followed"
    end
```

The two updates are separate writes. They do not use a transaction.

### 4.7 Send a chat message (real time)

```mermaid
sequenceDiagram
    autonumber
    actor A as Sender
    participant UIA as Sender browser
    participant API as messageController
    participant DB as MongoDB
    participant CDN as Cloudinary
    participant IO as Socket.io
    participant UIB as Recipient browser

    Note over UIA,UIB: Both browsers connected their socket at page load<br/>(userSocketMap[userId] = socket.id)

    A->>UIA: Type message, click send
    UIA->>API: POST /api/messages {recipientId, message, img?}
    API->>DB: Conversation.findOne({participants: [me, recipient]})
    opt no conversation
        API->>DB: new Conversation(...).save()
    end
    opt img present
        API->>CDN: upload(img)
        CDN-->>API: secure_url
    end
    par
        API->>DB: new Message(...).save()
    and
        API->>DB: conversation.lastMessage = {text, sender}
    end
    API->>IO: getRecipientSocketId(recipientId)
    alt recipient online
        IO-->>UIB: emit "newMessage" (message)
        UIB->>UIB: Append to open chat,<br/>update chat list, play sound if not focused
    else recipient offline
        Note over IO: No event. The recipient loads the message later<br/>with GET /api/messages/:otherUserId
    end
    API-->>UIA: 201 message
    UIA->>UIA: Append message, update lastMessage
```

### 4.8 Read receipts ("seen")

```mermaid
sequenceDiagram
    autonumber
    participant UIB as Reader browser
    participant IO as Socket.io
    participant DB as MongoDB
    participant UIA as Sender browser

    UIB->>UIB: Last message in open chat is from the other user
    UIB->>IO: emit "markMessagesAsSeen" {conversationId, userId: sender}
    IO->>DB: Message.updateMany({conversationId, seen:false}, seen=true)
    IO->>DB: Conversation.lastMessage.seen = true
    IO-->>UIA: emit "messagesSeen" {conversationId}
    UIA->>UIA: Mark messages as seen (blue tick)<br/>and update chat list
```

### 4.9 Open a chat

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant UI as ChatPage
    participant MC as MessageContainer
    participant API as API

    UI->>API: GET /api/messages/conversations
    API-->>UI: conversations (other participant only)
    alt user clicks an existing conversation
        UI->>MC: set selectedConversationAtom
        MC->>API: GET /api/messages/:otherUserId
        API-->>MC: messages (oldest first)
    else user searches a new username
        UI->>API: GET /api/users/profile/:username
        API-->>UI: user
        UI->>UI: Add mock conversation (no request)
        Note over MC: No messages are loaded for a mock conversation.<br/>The first send makes the real conversation (§4.7).
    end
```
