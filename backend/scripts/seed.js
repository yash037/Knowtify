// Seed the database with demo users, posts, replies, likes, follows and chats.
//
//   npm run seed          -> remove old seed data, then insert fresh seed data
//   npm run seed:clean    -> remove seed data only
//
// Seed users have emails ending in SEED_DOMAIN. The script deletes only those users
// and the posts, conversations and messages that involve them. Real accounts stay.
// Real accounts are linked to the demo data: they follow the seed users, some seed
// users follow them, and they get a few conversations, so the feed and chat list
// are not empty after login.
//
// Images are public URLs (randomuser.me portraits, picsum.photos photos).
// They are not uploaded to Cloudinary.
//
// All seed users log in with SEED_PASSWORD.

import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../models/userModel.js";
import Post from "../models/postModel.js";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";

const SEED_DOMAIN = "@seed.knowtify.dev";
const SEED_PASSWORD = "knowtify123";

const avatar = (gender, n) => `https://randomuser.me/api/portraits/${gender}/${n}.jpg`;
const photo = (seed, w = 800, h = 500) => `https://picsum.photos/seed/knowtify-${seed}/${w}/${h}`;

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
const USERS = [
	{ key: "sharma", name: "Dr. Anita Sharma", username: "prof.sharma", pic: avatar("women", 65), bio: "HOD, Computer Science. Office hours: Mon/Wed 3–5 PM, Room 204." },
	{ key: "vikram", name: "Vikram Rao", username: "vikram.tpo", pic: avatar("men", 52), bio: "Training & Placement Officer. Placement updates are posted here first." },
	{ key: "rahul", name: "Rahul Verma", username: "rahul.verma", pic: avatar("men", 32), bio: "Final year CSE · Coding Club lead · Ask me about hackathons." },
	{ key: "arjun", name: "Arjun Mehta", username: "arjun.mehta", pic: avatar("men", 45), bio: "Final year IT · Student placement coordinator · SDE intern @ fintech." },
	{ key: "ananya", name: "Ananya Das", username: "ananya.das", pic: avatar("women", 68), bio: "Final year ECE · Research assistant, IoT lab · Library committee." },
	{ key: "sneha", name: "Sneha Iyer", username: "sneha.iyer", pic: avatar("women", 44), bio: "3rd year · Cultural committee secretary · Classical dancer." },
	{ key: "karan", name: "Karan Singh", username: "karan.singh", pic: avatar("men", 75), bio: "3rd year Mech · College cricket captain 🏏" },
	{ key: "priya", name: "Priya Nair", username: "priya.nair", pic: avatar("women", 21), bio: "2nd year CSE · Notes, notes and more notes 📚" },
	{ key: "neha", name: "Neha Gupta", username: "neha.gupta", pic: avatar("women", 12), bio: "2nd year IT · Photography club · Coffee addict." },
	{ key: "rohit", name: "Rohit Kumar", username: "rohit.kumar", pic: avatar("men", 22), bio: "2nd year CSE · Learning web dev · Gym in the evening." },
];

// Who follows whom (by key). Staff and seniors are followed by most people.
const FOLLOWS = {
	sharma: ["vikram", "rahul", "ananya"],
	vikram: ["sharma", "arjun"],
	rahul: ["sharma", "vikram", "arjun", "priya", "rohit", "ananya"],
	arjun: ["sharma", "vikram", "rahul", "neha", "ananya"],
	ananya: ["sharma", "rahul", "arjun", "sneha"],
	sneha: ["sharma", "karan", "neha", "priya", "ananya"],
	karan: ["sharma", "sneha", "rohit", "vikram"],
	priya: ["sharma", "vikram", "rahul", "arjun", "sneha", "neha", "rohit"],
	neha: ["sharma", "vikram", "arjun", "priya", "sneha", "rohit"],
	rohit: ["sharma", "vikram", "rahul", "karan", "priya", "neha"],
};

// Seed users that also follow each real account.
const FOLLOW_REAL_USER = ["rahul", "priya", "neha", "karan"];

// ---------------------------------------------------------------------------
// Posts: [author, text, image?, daysAgo, likedBy[], replies[[author, text]]]
// ---------------------------------------------------------------------------
const POSTS = [
	["sharma", "📢 Mid-semester exams start on 8 December. The timetable is on the notice board and the department website. No changes will be made after Friday.", null, 0.2,
		["rahul", "priya", "neha", "rohit", "arjun", "ananya"],
		[["priya", "Ma'am, is the syllabus till Unit 3 or Unit 4?"], ["sharma", "Till Unit 3 for all subjects."], ["rohit", "Thank you ma'am 🙏"]]],
	["vikram", "🎯 Campus placement drive: a product company is visiting on 5 December. Eligibility: CGPA 7.0+, no active backlogs. Register on the placement portal before 1 December.", photo("placement-drive"), 0.5,
		["arjun", "rahul", "ananya", "neha", "sharma"],
		[["arjun", "Shared this in all final-year groups 👍"], ["ananya", "Is it open for ECE students too?"], ["vikram", "Yes, CSE, IT and ECE are eligible."]]],
	["rahul", "Coding Club is hosting a 24-hour hackathon this weekend! Teams of 2–4. Food, Wi-Fi and mentors sorted. Register at the club desk near the canteen. 💻🔥", photo("hackathon"), 1,
		["priya", "rohit", "neha", "arjun", "sneha", "karan"],
		[["rohit", "Can 2nd years participate?"], ["rahul", "Of course! Most of the mentors are seniors, so it's a great place to learn."], ["priya", "Rohit, let's make a team 😄"]]],
	["sneha", "Auditions for the annual cultural fest are open! Dance, music, drama and stand-up. Auditions in the auditorium, 4–7 PM, all this week. 🎭🎶", photo("cultural-fest"), 1.5,
		["neha", "priya", "karan", "ananya"],
		[["neha", "Can the photography club cover it?"], ["sneha", "Yes please! DM me."]]],
	["karan", "🏏 Inter-department cricket tournament starts Monday. Mech vs CSE in the first match at 8 AM. Come and support your department!", photo("cricket-ground"), 2,
		["rohit", "sneha", "rahul"],
		[["rahul", "CSE is winning this year. Just saying 😎"], ["karan", "We'll see on Monday 😂"]]],
	["arjun", "Resume review session for final years on Thursday, 5 PM, Seminar Hall 2. Bring a printed copy. I'll share the ATS-friendly template I used for my internship.", null, 2.3,
		["vikram", "rahul", "ananya", "neha"],
		[["ananya", "Can you share the template here as well?"], ["arjun", "Sure, I'll post the link after the session."]]],
	["priya", "Uploaded my handwritten notes for Data Structures (Units 1–3) to the class drive. Hope it helps someone before the mid-sems! 📚", photo("study-notes"), 2.8,
		["rohit", "neha", "rahul", "sneha", "sharma"],
		[["rohit", "Lifesaver 🙌"], ["neha", "Your notes are the best, thank you!"]]],
	["ananya", "The central library now stays open till 11 PM during exam weeks. The new reading room on the 2nd floor has charging points at every desk. 🔌", photo("library"), 3.2,
		["priya", "rohit", "rahul", "neha"],
		[["rohit", "Finally!! 🎉"]]],
	["neha", "Golden hour at the main building today 📸", photo("campus-sunset"), 3.6,
		["sneha", "priya", "karan", "rohit", "ananya"],
		[["sneha", "This is beautiful! Can we use it for the fest poster?"], ["neha", "Yes, of course!"]]],
	["rohit", "Built my first full-stack project: a to-do app with React and Express. Small step, but I'm happy 😄 Feedback welcome!", photo("laptop-code"), 4,
		["rahul", "priya", "neha"],
		[["rahul", "Nice work! Next step: add login with JWT."], ["rohit", "On it! Thanks bhaiya."]]],
	["sharma", "Reminder: the guest lecture on 'Careers in AI research' is tomorrow at 11 AM in the main auditorium. Attendance is mandatory for 3rd and 4th years.", photo("auditorium"), 4.5,
		["ananya", "rahul", "arjun", "sneha"],
		[["ananya", "Looking forward to it, ma'am."]]],
	["vikram", "Congratulations to the 14 students selected in last week's drive! 🎉 Offer letters will be sent by email this week.", photo("celebration"), 5,
		["sharma", "arjun", "rahul", "ananya", "priya", "neha", "karan"],
		[["arjun", "Congratulations everyone! 🎊"], ["rahul", "Huge! Well deserved."]]],
	["sneha", "Volunteers needed for the fest: decoration, registration desk and stage management. Fill the form at the cultural committee room. Free fest T-shirt for all volunteers 👕", null, 5.5,
		["priya", "neha", "rohit"],
		[["rohit", "Count me in for stage management!"]]],
	["karan", "Morning practice from tomorrow, 6:30 AM at the ground. Juniors are welcome to try out for the team.", null, 6,
		["rohit"],
		[]],
	["arjun", "Tip for juniors: start DSA early. 2 problems a day for a year > 10 problems a day for a month. Consistency wins. 💡", null, 7,
		["rohit", "priya", "neha", "rahul"],
		[["priya", "Saving this 🔖"], ["neha", "Any sheet you recommend?"], ["arjun", "Pick one popular sheet and finish it. Don't switch sheets every week."]]],
	["ananya", "Our IoT lab paper got accepted at a national conference! Thank you Sharma ma'am for the guidance 🙏", photo("lab-research"), 8,
		["sharma", "rahul", "arjun", "sneha", "priya"],
		[["sharma", "Very proud of the team. Well done, Ananya!"]]],
	["neha", "Photography club walk this Sunday, 7 AM, from the main gate. Bring any camera, phones are fine too! 📷", photo("photo-walk"), 9,
		["sneha", "priya"],
		[]],
	["rahul", "Hackathon results are out! Congrats to Team NullPointers for the win 🏆 Photos coming soon.", photo("trophy"), 10,
		["priya", "rohit", "arjun", "sharma", "neha"],
		[["rohit", "Next year that's us 💪"]]],
];

// ---------------------------------------------------------------------------
// Chats between seed users: [userA, userB, daysAgo, messages[[sender, text, image?]]]
// ---------------------------------------------------------------------------
const CHATS = [
	["rahul", "priya", 0.3, [
		["rahul", "Hey Priya! Are you joining the hackathon?"],
		["priya", "Yes! Rohit and I are making a team. We need one more person."],
		["rahul", "Ask Neha, she's good at UI design."],
		["priya", "Good idea! What should the theme be?"],
		["rahul", "Theme is 'Campus Life'. Something like a lost-and-found app would be cool."],
		["priya", "Ooh nice. Here's our rough idea", photo("chat-wireframe", 600, 400)],
		["rahul", "Looks solid 👍 Focus on a working demo first."],
	]],
	["arjun", "neha", 1.1, [
		["neha", "Hi Arjun bhaiya, can you check my resume?"],
		["arjun", "Sure, send it."],
		["neha", "Sent on email. Is one page enough?"],
		["arjun", "Yes. For freshers, always one page. Put projects above hobbies."],
		["neha", "Got it, thank you so much! 🙏"],
	]],
	["sneha", "karan", 1.6, [
		["sneha", "Karan, can the cricket team do a small performance at the fest opening?"],
		["karan", "Performance? We play cricket, not dance 😂"],
		["sneha", "A fun skit! 5 minutes only."],
		["karan", "Okay okay, I'll ask the team."],
		["sneha", "You're the best!"],
	]],
	["sharma", "ananya", 2.5, [
		["sharma", "Ananya, please send the final version of the paper by Friday."],
		["ananya", "Yes ma'am. I'm adding the results from the last experiment."],
		["ananya", "This is the updated graph", photo("chat-graph", 600, 400)],
		["sharma", "Good. Add error bars and a short caption."],
		["ananya", "Will do, ma'am."],
	]],
	["vikram", "arjun", 3, [
		["vikram", "Arjun, please share the list of students who registered for the drive."],
		["arjun", "Sir, 126 students so far. I'll send the sheet by evening."],
		["vikram", "Also remind them about the dress code."],
		["arjun", "Done, sir. Sent in all groups."],
	]],
	["rohit", "neha", 4.2, [
		["rohit", "Do you have yesterday's DBMS class notes?"],
		["neha", "Yes, wait"],
		["neha", "", photo("chat-notes", 600, 800)],
		["rohit", "Thanks! Your handwriting is so neat 😅"],
		["neha", "Haha, return the favour with OS notes 😛"],
	]],
	["priya", "sneha", 5, [
		["sneha", "Priya, want to volunteer at the registration desk for the fest?"],
		["priya", "Yes! What time?"],
		["sneha", "10 AM to 1 PM, both days."],
		["priya", "Perfect, I'm in 🎉"],
	]],
];

// Chats between each real account ("ME") and seed users.
// The last message in some chats is unread, so the chat list shows a mix of states.
const chatsWithRealUser = (firstName) => [
	["sharma", 0.1, false, [
		["sharma", `Hello ${firstName}, please submit the Data Structures assignment by Monday.`],
		["ME", "Yes ma'am, I'm almost done."],
		["sharma", "Also, you're nominated for the coding contest next month. Please confirm."],
	]],
	["rahul", 0.25, true, [
		["rahul", `Hey ${firstName}! Joining the hackathon this weekend?`],
		["ME", "Thinking about it. Is the team size fixed?"],
		["rahul", "2 to 4 people. Priya's team needs one more member."],
		["ME", "Nice, I'll talk to her."],
		["rahul", "Here's the venue, see you there 🔥", photo("chat-venue", 600, 400)],
	]],
	["priya", 0.4, true, [
		["priya", "Hiii! Rahul bhaiya said you might join our team?"],
		["ME", "Yes! What are you building?"],
		["priya", "A lost-and-found app for campus 😄"],
		["ME", "Cool, I can do the backend."],
		["priya", "Perfect!! Meet at the library at 5?"],
		["ME", "Done 👍"],
	]],
	["karan", 2, true, [
		["karan", "Bro, cricket practice tomorrow 6:30 AM. Coming?"],
		["ME", "6:30?? 😴"],
		["karan", "Champions wake up early 😂"],
		["ME", "Fine, I'll be there."],
	]],
];

// ---------------------------------------------------------------------------
const DAY = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY);
const pick = (key, ids) => {
	const id = ids[key];
	if (!id) throw new Error(`Unknown seed user key: ${key}`);
	return id;
};

async function clean() {
	const seedUsers = await User.find({ email: { $regex: `${SEED_DOMAIN.replace(/\./g, "\\.")}$` } }, "_id");
	const seedIds = seedUsers.map((u) => u._id);
	const seedIdStrings = seedIds.map(String);

	const convs = await Conversation.find({ participants: { $in: seedIds } }, "_id");
	const convIds = convs.map((c) => c._id);

	const [m, c, p] = await Promise.all([
		Message.deleteMany({ conversationId: { $in: convIds } }),
		Conversation.deleteMany({ _id: { $in: convIds } }),
		Post.deleteMany({ postedBy: { $in: seedIds } }),
	]);
	// Remove seed users from real users' follow lists, likes and replies.
	await User.updateMany({}, { $pull: { followers: { $in: seedIdStrings }, following: { $in: seedIdStrings } } });
	await Post.updateMany({}, { $pull: { likes: { $in: seedIds }, replies: { userId: { $in: seedIds } } } });
	const u = await User.deleteMany({ _id: { $in: seedIds } });

	console.log(`Removed: ${u.deletedCount} users, ${p.deletedCount} posts, ${c.deletedCount} conversations, ${m.deletedCount} messages`);
}

async function seed() {
	const hashed = await bcrypt.hash(SEED_PASSWORD, 10);
	const realUsers = await User.find({ email: { $not: new RegExp(`${SEED_DOMAIN.replace(/\./g, "\\.")}$`) }, isBot: { $ne: true } });

	// Users ------------------------------------------------------------------
	const ids = {};
	for (const u of USERS) ids[u.key] = new mongoose.Types.ObjectId();

	const followers = Object.fromEntries(USERS.map((u) => [u.key, []]));
	for (const [who, list] of Object.entries(FOLLOWS)) for (const target of list) followers[target].push(String(ids[who]));

	const userDocs = USERS.map((u, i) => {
		const following = FOLLOWS[u.key].map((k) => String(pick(k, ids)));
		const followerList = [...followers[u.key]];
		for (const real of realUsers) {
			followerList.push(String(real._id)); // every real account follows every seed user
			if (FOLLOW_REAL_USER.includes(u.key)) following.push(String(real._id));
		}
		const created = ago(30 - i);
		return {
			...new User({
				_id: ids[u.key],
				name: u.name,
				username: u.username,
				email: `${u.username}${SEED_DOMAIN}`,
				password: hashed,
				profilePic: u.pic,
				bio: u.bio,
				followers: followerList,
				following,
			}).toObject(),
			createdAt: created,
			updatedAt: created,
		};
	});
	await User.collection.insertMany(userDocs);

	for (const real of realUsers) {
		const seedIdStrings = Object.values(ids).map(String);
		const followedBy = FOLLOW_REAL_USER.map((k) => String(ids[k]));
		await User.updateOne(
			{ _id: real._id },
			{ $addToSet: { following: { $each: seedIdStrings }, followers: { $each: followedBy } } }
		);
	}

	// Posts ------------------------------------------------------------------
	const byKey = Object.fromEntries(USERS.map((u) => [u.key, u]));
	const postDocs = POSTS.map(([author, text, img, daysAgo, likedBy, replies]) => {
		const created = ago(daysAgo);
		return {
			...new Post({
				postedBy: pick(author, ids),
				text,
				img: img || undefined,
				likes: likedBy.map((k) => pick(k, ids)),
				replies: replies.map(([k, t]) => ({
					userId: pick(k, ids),
					text: t,
					username: byKey[k].username,
					userProfilePic: byKey[k].pic,
				})),
			}).toObject(),
			createdAt: created,
			updatedAt: created,
		};
	});
	await Post.collection.insertMany(postDocs);

	// Conversations and messages ---------------------------------------------
	const convDocs = [];
	const msgDocs = [];

	const addChat = (aId, bId, idOf, daysAgo, messages, lastSeen) => {
		const convId = new mongoose.Types.ObjectId();
		const start = ago(daysAgo).getTime() - messages.length * 4 * 60 * 1000;
		messages.forEach(([sender, text, img], i) => {
			const at = new Date(start + i * 4 * 60 * 1000);
			const isLast = i === messages.length - 1;
			msgDocs.push({
				...new Message({
					conversationId: convId,
					sender: idOf(sender),
					text,
					img: img || "",
					seen: isLast ? lastSeen : true,
				}).toObject(),
				createdAt: at,
				updatedAt: at,
			});
		});
		const [lastSender, lastText] = messages[messages.length - 1];
		const updated = new Date(start + (messages.length - 1) * 4 * 60 * 1000);
		convDocs.push({
			...new Conversation({
				_id: convId,
				participants: [aId, bId],
				lastMessage: { text: lastText || "📷 Image", sender: idOf(lastSender), seen: lastSeen },
			}).toObject(),
			createdAt: new Date(start),
			updatedAt: updated,
		});
	};

	for (const [a, b, daysAgo, messages] of CHATS) {
		addChat(pick(a, ids), pick(b, ids), (k) => pick(k, ids), daysAgo, messages, true);
	}
	for (const real of realUsers) {
		const firstName = (real.name || real.username).split(" ")[0];
		for (const [other, daysAgo, lastSeen, messages] of chatsWithRealUser(firstName)) {
			addChat(real._id, pick(other, ids), (k) => (k === "ME" ? real._id : pick(k, ids)), daysAgo, messages, lastSeen);
		}
	}

	await Conversation.collection.insertMany(convDocs);
	await Message.collection.insertMany(msgDocs);

	console.log(
		`Inserted: ${userDocs.length} users, ${postDocs.length} posts, ${convDocs.length} conversations, ${msgDocs.length} messages`
	);
	if (realUsers.length) {
		console.log(`Linked real accounts: ${realUsers.map((u) => u.username).join(", ")}`);
	}
	console.log(`Seed users log in with their username (e.g. ${USERS[0].username}) and the SEED_PASSWORD in this file.`);
}

const onlyClean = process.argv.includes("--clean");

try {
	await mongoose.connect(process.env.MONGO_URI);
	await clean();
	if (!onlyClean) await seed();
} catch (err) {
	console.error("Seed failed:", err.message);
	process.exitCode = 1;
} finally {
	await mongoose.disconnect();
}
