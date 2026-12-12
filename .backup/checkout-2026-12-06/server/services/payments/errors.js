/** An error with an HTTP status and a short code the business's code can check. */
export class PaymentError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.publicCode = code;
  }
}
