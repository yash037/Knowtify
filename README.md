# Knowtify

Knowtify is a web app tailored for college environments, enabling college staff, seniors, and batch-mates to post notifications and posts for various activities. The platform includes a low latency chat facility, upvoting system for posts, and a discussion section under each user post.

## Features
- **Notification/Posts**: College staff, seniors, and batch-mates can post notifications or posts for various activities.
- **Chat Facility**: Low latency chat between users on the platform using Socket.io.
- **Upvoting System**: Users can upvote a post, which increases the weight of different posts.
- **Discussion Section**: Supports discussions under user posts where viewers can ask questions and engage further.

## Tech Stack
- **Frontend**: React.js, Chakra UI, Socket.io
- **Backend**: Node.js, Express.js, JWT Authentication
- **Database and Cloud Storage**: MongoDB, Cloudinary

## Project Structure

```text
Knowtify/
├── backend/            Node.js + Express API and Socket.io server
│   ├── controllers/    Request handlers (business logic)
│   ├── models/         Mongoose schemas
│   ├── routes/         URL-to-controller mapping
│   ├── middlewares/    protectRoute (JWT check)
│   ├── socket/         Socket.io server and online-user map
│   ├── scripts/        seed.js (demo data)
│   ├── vendor/         Local fix for a dependency that breaks on Node.js 25+
│   └── server.js       Entry point
├── frontend/           React + Vite application
└── docs/               HLD, LLD, API reference and sequence diagrams
```

## Setup

### Prerequisites
- Node.js 18 or later, and npm
- A MongoDB database (MongoDB Atlas free tier works)
- A Cloudinary account (optional, only for image uploads)

### 1. Install packages

```sh
cd backend && npm install
cd ../frontend && npm install
```

### 2. Add `backend/.env`

| Name | Required | Purpose |
|------|----------|---------|
| `PORT` | No (default `5000`) | Backend port. The frontend proxy expects `5000`. |
| `MONGO_URI` | Yes | MongoDB connection string, for example `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/knowtify` |
| `JWT_SECRET` | Yes | Long random text that signs login tokens. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | No | Image uploads. Without them the app works, but uploads fail. |
| `CLIENT_URL` | No | Allowed Socket.io origin, only if the frontend is hosted on a different origin. |

Do not commit `.env`. It is in `backend/.gitignore`.

### 3. Start in development mode (two terminals)

```sh
cd backend && npm run dev      # API + Socket.io on http://localhost:5000 (nodemon)
```

```sh
cd frontend && npm run dev     # app on http://localhost:3000
```

Open `http://localhost:3000`. Vite forwards `/api` and `/socket.io` to port 5000, so the browser uses one origin.
Nodemon restarts the backend when a `.js` or `.json` file changes. It does not watch `.env`: after you change `.env`, type `rs` in the backend terminal.

### 4. (Optional) Add demo data

```sh
cd backend && npm run seed         # 10 demo users with posts, replies, likes, follows and chats
cd backend && npm run seed:clean   # remove the demo data only
```

Demo users have emails ending in `@seed.knowtify.dev` and share the password in `backend/scripts/seed.js` (`SEED_PASSWORD`). Real accounts are kept. The seed also makes each real account follow the demo users and gives it four chats.

### Production

```sh
cd backend && npm run build   # installs packages and builds frontend/dist
cd backend && npm start       # serves the API, the socket and frontend/dist on one port
```

On Render: root directory `backend`, build command `npm run build`, start command `npm start`.

## Documentation

| Document | Contents |
|----------|----------|
| [docs/hld.md](docs/hld.md) | High-level design: system context, containers, deployment, design decisions |
| [docs/lld.md](docs/lld.md) | Low-level design: backend components, data model, auth, Socket.io events, frontend state |
| [docs/api.md](docs/api.md) | All REST endpoints and sequence diagrams for the main flows |

The diagrams use Mermaid, so GitHub shows them directly.

## Usage
After completing the setup, you can start using Knowtify. College staff, seniors, and batch-mates can post notifications and interact with each other through the chat facility. Users can upvote posts to increase their visibility and engage in discussions under each post.

<!--
## Contributing
Feel free to fork the repository and make changes. Pull requests are welcome. For major changes, please open an issue first to discuss what you would like to change.

## License
This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
-->

## Contributors
- [Yash Sharma](https://github.com/yash037)
- [Jagmohan Sharma](https://github.com/jaggi037)

## Acknowledgments
- Special thanks to the developers and maintainers of the libraries and tools used in this project.

