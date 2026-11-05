// Wraps an async route handler so any thrown error or rejected promise
// is passed to next(), which sends it to the central error handler in app.js.
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;
