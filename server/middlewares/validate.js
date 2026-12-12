// Checks req.body against a Zod schema.
// Bad input  -> 400 with a message for each field. Nested fields use their full path, like "owner.email".
// Good input -> req.body is replaced with the cleaned data (trimmed, lowercase
//               email, defaults filled, unknown fields removed).
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});

  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) {
      if (issue.path.length) (fields[issue.path.join(".")] ??= []).push(issue.message);
    }
    return res.status(400).json({ error: "Invalid input", fields });
  }

  req.body = result.data;
  next();
};

// Checks that URL params like :id are real UUIDs, so a bad link gets a 400
// instead of a database error.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const validateId = (...names) => (req, res, next) => {
  for (const name of names) {
    if (!uuid.test(req.params[name] ?? "")) {
      return res.status(400).json({ error: `Invalid ${name}` });
    }
  }
  next();
};
