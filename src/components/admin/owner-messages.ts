/**
 * Error texts that only the owner can meet. They are not in messages/, because those files are sent
 * to every public page, and these talk about costs and partners (SEC-03). English only (D-046).
 * The owner's root layout adds them to the messages of the panel; tests/design/owner-messages.test.ts
 * checks that every key used in the code is here.
 */
export const ownerMessages = {
  quotationOwner: {
    errors: {
      copyClosed: "That booking already has an agreed price, or it is closed. Choose one that is still being quoted.",
      draftExists: "That booking already has a draft quotation. Open it, or put it away first.",
      alreadySent: "This quotation was sent, so it cannot be changed. Make a new revision instead.",
      eventPast: "The event date is over. Correct the date in the booking first.",
    },
  },
  booking: {
    errors: {
      serviceTwice: "Each kind of service can be in the list only once.",
      bothTimes: "Give both the start and the end, or neither.",
      sameTime: "The end must differ from the start.",
      useCancel: "Use “Cancel this booking” instead, so that the charge is decided.",
      tooManyDays: "Choose at most 92 days at a time.",
      dateNeeded: "Fill in the event date first. The reports need it.",
      noCharge: "No price was agreed and nothing was paid, so there can be no charge. Enter 0.",
      chargeTooHigh: "The charge cannot be more than the agreed price and what was paid for a food tasting.",
    },
  },
  assignment: {
    errors: {
      notApproved: "Choose vendors who are approved.",
      alreadyAsked: "One of these vendors is already asked for this. Choose others, or cancel the earlier request.",
      waitForNew: "You asked for a new price. Wait for it, or decline the old one.",
    },
  },
  tasting: {
    errors: {
      paid: "The charge is already paid. Make that payment void first if it was wrong.",
      otherAmount: "Record the agreed charge. To take another amount, change the charge first.",
    },
  },
  settings: {
    errors: {
      sameDays: "There is already a line with this number of days.",
      noSteps: "Keep at least one step.",
      sameRule: "Another step already completes itself this way.",
    },
  },
  workflow: {
    errors: {
      reasonNeeded: "Please write a reason first.",
      quotationExpired: "This quotation has expired. Send a renewed one.",
      advanceMissing:
        "The verified advance is less than what is needed. Verify a payment, or write why you are confirming without it.",
      vendorsMissing: "Some services still need a vendor who has taken the job.",
      nothingOwed: "No money is owed to the customer, so there is nothing to refund.",
      stillOwed: "Part of the refund has not been paid yet.",
      priceNotAccepted: "The customer has not accepted a price yet, so this booking cannot move that far.",
      bookingNotConfirmed: "The booking must be confirmed before a vendor can be assigned.",
      costMissing: "Agree the vendor's cost first.",
    },
  },
  packages: {
    errors: {
      guestsOutside: "The number of guests the base price is for must fit.",
      emptyMenu: "Add dishes first. A package on the website needs a menu.",
    },
  },
  money: {
    errors: {
      zero: "Enter an amount above zero.",
      noAgreedPrice: "The customer has not accepted a price yet, so there is nothing to pay.",
      overpayment: "This is more than what is still to pay. Tick here if the amount is right.",
      sameReference: "This reference was used before. Tick here if it really is another payment.",
      futureDate: "Choose today or an earlier date.",
      moreThanDue: "This is more than what is still to pay.",
      partMissing: "Enter how much has been paid. It must be less than the whole amount.",
      partnerNotActive: "Choose a partner who is active.",
      alreadyVoid: "This is already void. Reload the page to see it.",
      doubleCount: "A vendor of this booking may already cover this. Their cost counts without being entered here. Tick here if this is something else.",
      billAttached: "This expense already has a bill.",
      sharesNotWhole: "The shares must add up to exactly 100%.",
      percent: "Enter a percentage above 0 with at most two decimals, for example 33.33.",
      samePartner: "Each partner can be in the list only once.",
      dateTaken: "There is already an agreement that starts on this date.",
      voidExpenseInstead: "This belongs to an expense. Void the expense and this goes with it.",
      voidDistributionInstead: "This belongs to a profit distribution. Void the distribution and this goes with it.",
      nothingToSettle: "The balance is zero, so there is nothing to settle.",
      balanceChanged: "The balance changed in the meantime. Reload the page and check the new amount.",
      periodOrder: "The last day must not be before the first day.",
      sharesMissing: "There is no share agreement for this period. Add one first.",
      sharesChanged: "The shares changed on {date}. Share out the time before and after it separately.",
      figuresChanged: "The figures changed since you prepared this. Discard it and prepare a new one.",
      noVendorPrice: "No price has been accepted from this vendor for this booking yet.",
      overAgreed: "This is more than what is still due to the vendor. Tick here if the amount is right.",
      moreThanPaid: "This is more than what the vendor has been paid.",
      settledTooHigh: "This is more than the agreed cost.",
      baseUnknown: "The amount for this percentage is not known yet. Enter a fixed amount instead.",
      moreThanPrice: "This is more than the price itself.",
      rewardBooking: "Choose an open booking of this customer with enough left to pay.",
      moreThanReceived: "This is more than the money received from the customer.",
      moreThanOwed: "This is more than what you owe the customer.",
      moreThanProfit: "This is more than the profit that has not been shared out yet. Confirm that you want this.",
    },
  },
} as const;
