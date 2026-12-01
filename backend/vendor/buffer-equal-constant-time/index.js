"use strict";
// Drop-in replacement for buffer-equal-constant-time@1.0.1.
// The original reads SlowBuffer.prototype, and SlowBuffer was removed in Node.js 25,
// so jsonwebtoken -> jws -> jwa crashes at load time. This version uses the
// built-in crypto.timingSafeEqual. It is wired in via "overrides" in backend/package.json.
const { timingSafeEqual } = require("crypto");

function bufferEq(a, b) {
	if (!Buffer.isBuffer(a) || !Buffer.isBuffer(b)) return false;
	if (a.length !== b.length) return false;
	return timingSafeEqual(a, b);
}

// The original package also exposed these helpers. Nothing in this project uses them.
bufferEq.install = function () {};
bufferEq.restore = function () {};

module.exports = bufferEq;
