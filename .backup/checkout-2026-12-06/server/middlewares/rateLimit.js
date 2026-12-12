// Slows down password guessing: at most `max` failed sign-ins per email + IP
// in `windowMs`. Kept in memory, so it resets when the server restarts.
const failures = new Map(); // key -> { count, resetAt }

const keyFor = (req) => `${req.ip}|${String(req.body?.email ?? "").trim().toLowerCase()}`;

export const loginLimiter = ({ max = 10, windowMs = 15 * 60 * 1000 } = {}) => {
  const limiter = (req, res, next) => {
    const entry = failures.get(keyFor(req));
    if (entry && entry.resetAt > Date.now() && entry.count >= max) {
      const minutes = Math.ceil((entry.resetAt - Date.now()) / 60000);
      res.status(429);
      throw new Error(`Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
    }
    next();
  };

  // Controllers call these after checking the password.
  limiter.fail = (req) => {
    const key = keyFor(req);
    const entry = failures.get(key);
    if (!entry || entry.resetAt <= Date.now()) failures.set(key, { count: 1, resetAt: Date.now() + windowMs });
    else entry.count += 1;
  };
  limiter.reset = (req) => failures.delete(keyFor(req));

  return limiter;
};

export const staffLoginLimiter = loginLimiter();
export const merchantLoginLimiter = loginLimiter();

// Reset emails: at most 5 requests per email + IP every 15 minutes, counting every request
// (not just failures), so nobody can flood someone's inbox.
const resetEmailLimiter = loginLimiter({ max: 5 });
export const forgotPasswordLimiter = (req, res, next) => {
  resetEmailLimiter(req, res, () => {
    resetEmailLimiter.fail(req);
    next();
  });
};

// Counts every request from one IP (plus an optional extra key, like a checkout id).
// Used on the public hosted page so nobody can send endless payment prompts.
export const perIpLimiter = ({ max, windowMs = 15 * 60 * 1000, keyOf = () => "" }) => {
  const hits = new Map(); // key -> { count, resetAt }
  return (req, res, next) => {
    const key = `${req.ip}|${keyOf(req)}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) hits.set(key, { count: 1, resetAt: now + windowMs });
    else if (entry.count >= max) {
      res.status(429);
      throw Object.assign(new Error("Too many tries. Wait a few minutes and try again."), { publicCode: "rate_limited" });
    } else entry.count += 1;
    next();
  };
};
