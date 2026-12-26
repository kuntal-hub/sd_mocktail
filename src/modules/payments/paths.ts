/** The receipt on paper: for the owner and for the customer who paid. */
export const receiptPath = (paymentId: string) => `/print/receipt/${paymentId}`;
