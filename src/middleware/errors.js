export function notFound(req, res) {
  res.status(404).json({ error: 'Route not found', requestId: req.id });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const candidate = Number(error.status ?? error.statusCode);
  const status = Number.isInteger(candidate) && candidate >= 400 && candidate <= 599
    ? candidate
    : 500;

  if (status >= 500) {
    console.error({
      message: error.message,
      path: req.path,
      requestId: req.id
    });
  }

  const message = status >= 500
    ? 'Internal server error'
    : (status === 400 ? 'Invalid request' : error.message);

  res.status(status).json({ error: message, requestId: req.id });
}
