function notFound(req, res) {
  res.status(404).json({ message: "Route not found" });
}

function errorHandler(error, req, res, next) {
  console.error(error);

  if (res.headersSent) {
    return next(error);
  }

  const status = Number(error.status || error.statusCode || 500);
  const message =
    process.env.NODE_ENV === "production" && status >= 500
      ? "Internal server error"
      : error.message || "Internal server error";

  return res.status(status).json({ message });
}

module.exports = { notFound, errorHandler };
