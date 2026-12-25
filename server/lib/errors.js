'use strict';

module.exports = function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
};
