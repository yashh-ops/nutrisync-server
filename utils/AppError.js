// An error we throw on purpose, with a status code and a stable machine-readable code.
export default class AppError extends Error {
  constructor(statusCode, message, code = 'ERROR', details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
