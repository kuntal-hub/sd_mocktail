/**
 * What each figure means, shown in a help tip beside it (§16.2). For the owner only, so English.
 * The calculation of each one is the function of the same idea in this folder.
 */
export const DEFINITIONS = {
  grossPrice: { label: "Gross price", text: "The selling price before discount, including tax if tax is on." },
  agreedPrice: {
    label: "Agreed price",
    text: "Gross price minus discount, as the customer accepted it. Later price changes do not alter it.",
  },
  received: { label: "Received", text: "Customer payments you have verified. Payments waiting for a check do not count." },
  customerDue: {
    label: "Customer due",
    text: "Agreed price minus price reductions, minus what was received, plus what was refunded. For a cancelled booking the cancellation charge takes the place of the agreed price. Below zero means you owe the customer.",
  },
  vendorDue: { label: "Vendor due", text: "Agreed vendor cost minus what you have paid the vendor." },
  commissionsPayable: { label: "Commissions to pay", text: "Commissions you have promised and not paid yet. They already count in the profit of their booking." },
  commissionsReceivable: { label: "Commissions to receive", text: "Commissions others owe you and have not paid yet. They already count in the profit of their booking." },
  vendorCost: {
    label: "Vendor cost",
    text: "What you agreed to pay vendors for these bookings, paid or not. After a cancellation, only what the vendor keeps.",
  },
  vendorPayments: { label: "Vendor payments", text: "Money you paid vendors on these days, less what they gave back. It can be for bookings of another month." },
  customerOutstanding: {
    label: "Customer outstanding",
    text: "What customers still have to pay on all bookings that are confirmed, finished or cancelled with a charge. Whatever the dates above.",
  },
  vendorOutstanding: { label: "Vendor outstanding", text: "What vendors still get for all bookings that are confirmed or finished. Whatever the dates above." },
  owedToCustomers: { label: "Owed to customers", text: "Money you still have to give back, after a cancellation or an overpayment." },
  revenue: {
    label: "Revenue",
    text: "Agreed price without tax, minus price reductions. For a cancelled booking, only the cancellation charge you kept.",
  },
  grossMargin: { label: "Gross margin", text: "Revenue minus the agreed vendor cost." },
  netProfit: {
    label: "Net profit",
    text: "Revenue minus vendor cost, commissions you pay and expenses, plus commissions you receive. A booking counts in the month of its event, once completed. An expense counts on its own date. Partner money never changes it.",
  },
  projection: {
    label: "Projection",
    text: "Also counts confirmed bookings that are still to come. These figures can change.",
  },
  cashFlow: { label: "Cash flow", text: "Money that really came in or went out, on the day it moved. It is not the same as profit." },
  expensesTotal: {
    label: "Total expenses",
    text: "All expenses dated in this period, paid or not. Void ones do not count. Vendor payments are not expenses.",
  },
  expensesPaid: { label: "Paid", text: "The part of these expenses that has been paid, by the business or by a partner." },
  expensesDue: { label: "Still to pay", text: "The part of these expenses that has not been paid yet." },
  partnerBalance: {
    label: "Balance",
    text: "Contributions, expenses paid personally and profit shares, minus withdrawals and settlements. Above zero, the business holds this money for the partner. Below zero, the partner owes it to the business.",
  },
  contributed: { label: "Contributed", text: "Money the partner put into the business. It is not revenue." },
  withdrawn: { label: "Withdrawn", text: "Money the partner took out. It is not an expense." },
  settled: {
    label: "Settled",
    text: "What the business paid the partner to clear the balance. Below zero, the partner paid the business.",
  },
  paidPersonally: {
    label: "Paid personally",
    text: "Business expenses this partner paid from their own pocket. Each is recorded once as an expense and credited to the partner.",
  },
  profitShare: { label: "Profit shares", text: "The partner's part of the profits that were shared out." },
  undistributedProfit: {
    label: "Profit not shared out",
    text: "Net profit of all time up to today, minus every profit distribution you confirmed.",
  },
} as const satisfies Record<string, { label: string; text: string }>;

export type FigureKey = keyof typeof DEFINITIONS;
