// Load .env first: ES module imports run before the code in this file,
// and socket.js reads process.env when it loads.
import "dotenv/config";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import connectDB from "./db/connectDB.js";
import cookieParser from "cookie-parser";
import userRoutes from "./routes/userRoutes.js";
import postRoutes from "./routes/postRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import { v2 as cloudinary } from "cloudinary";
import { app, server } from "./socket/socket.js";
import job from "./cron/cron.js";
import ensureChatBotExists from "./utils/helpers/ensureChatBotExists.js";

const PORT = process.env.PORT || 5000;
// Resolve paths from this file, not from the working directory,
// so the server works from any folder.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDist = path.join(__dirname, "..", "frontend", "dist");

// Cloudinary config
cloudinary.config({
	cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
	api_key: process.env.CLOUDINARY_API_KEY,
	api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Middlewares
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Routes
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/messages", messageRoutes);

// Serve frontend in production
if (process.env.NODE_ENV === "production") {
	app.use(express.static(frontendDist));
	app.get("*", (req, res) => res.sendFile(path.join(frontendDist, "index.html")));
}

// ✅ This ensures everything (DB, bot, cron) is ready *before* server starts
const start = async () => {
	try {
		await connectDB();
		// await ensureChatBotExists();
		job.start();

		server.listen(PORT, () => {
			console.log(`✅ Server started at http://localhost:${PORT}`);
		});
	} catch (err) {
		console.error("❌ Failed to start server:", err);
		process.exit(1);
	}
};

start();
