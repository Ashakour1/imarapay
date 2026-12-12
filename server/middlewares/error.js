// Last stop for any error thrown in a route or controller.
// Not wrapped in asyncHandler: Express only treats a function as an error
// handler when it takes exactly 4 arguments (err, req, res, next).
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  // A controller set res.status(...) before throwing, or the error carries a status
  // (e.g. paymentError in payments.service.js). Otherwise it's a real bug -> 500.
  let statusCode = res.statusCode !== 200 ? res.statusCode : err.status && err.status >= 400 ? err.status : 500;
  let message = err.message;

  // Prisma: a unique rule was broken (e.g. two requests with the same email at once).
  if (err.code === "P2002") {
    statusCode = 400;
    message = "This already exists";
  }

  // Multer: an upload broke a limit (too big, too many files).
  if (err.name === "MulterError") {
    statusCode = 400;
    message = err.code === "LIMIT_FILE_SIZE" ? "Files can be up to 10 MB" : "That upload isn't allowed";
  }

  // Body that isn't valid JSON.
  if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "The request body isn't valid JSON";
  }

  if (statusCode === 500) console.error(err);

  res.status(statusCode).json({
    message: statusCode === 500 && process.env.NODE_ENV !== "development" ? "Something went wrong" : message,
    // A short code the business's code can check, e.g. "limit_exceeded" (public API errors).
    ...(err.publicCode ? { code: err.publicCode } : {}),
    stack: process.env.NODE_ENV === "development" ? err.stack : null,
  });
};
