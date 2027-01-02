const SAFE_MESSAGES = new Map([
  [400, 'Invalid request'],
  [401, 'Authentication required'],
  [403, 'Forbidden'],
  [404, 'Route not found'],
  [405, 'Method not allowed'],
  [408, 'Request timeout'],
  [409, 'Request conflict'],
  [413, 'Request body too large'],
  [415, 'Unsupported media type'],
  [422, 'Request validation failed'],
  [429, 'Too many requests'],
  [503, 'Service temporarily unavailable']
]);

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
    // Log correlation metadata only; raw database/provider errors may contain
    // sensitive implementation details and must not reach routine application logs.
    console.error({
      type: error.name || 'Error',
      code: error.code || undefined,
      requestId: req.id
    });
  }

  const message = SAFE_MESSAGES.get(status) || (status >= 500
    ? 'Internal server error'
    : 'Request could not be processed');

  res.status(status).json({ error: message, requestId: req.id });
}
