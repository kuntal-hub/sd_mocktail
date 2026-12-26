import type { PolicyKey } from "./blocks";

/**
 * Starting texts for the policies (PUB-13). They describe only how this website and its booking steps
 * work. They contain no amounts, percentages, registration numbers or legal facts: those are the
 * owner's to add. Until the owner confirms a text, its page says "Draft: owner must review".
 */
interface DraftSection {
  title: { en: string; bn: string };
  text: { en: string; bn: string };
  photoAssetId: null;
}
const draft = (titleEn: string, titleBn: string, textEn: string, textBn: string): DraftSection => ({
  title: { en: titleEn, bn: titleBn },
  text: { en: textEn, bn: textBn },
  photoAssetId: null,
});

export const POLICY_DRAFTS: Record<PolicyKey, DraftSection[]> = {
  terms: [
    draft(
      "Prices on this website",
      "এই ওয়েবসাইটের দাম",
      "Prices shown on this website are estimates. The final price is the one in the quotation we send you. Where no price is shown, we tell you the price after you ask.",
      "এই ওয়েবসাইটে দেখানো দামগুলি আনুমানিক। আপনাকে পাঠানো কোটেশনে যে দাম থাকে, সেটিই চূড়ান্ত। যেখানে দাম দেখানো নেই, সেখানে আপনি জানতে চাইলে আমরা দাম জানাই।",
    ),
    draft(
      "Quotation and booking",
      "কোটেশন ও বুকিং",
      "An enquiry is not a booking. A booking is confirmed only after you have accepted a quotation and we have received the advance written in it. Each quotation says until which date it is valid.",
      "খোঁজ নেওয়া মানেই বুকিং নয়। আপনি কোটেশন গ্রহণ করার পর এবং তাতে লেখা অগ্রিম আমরা পাওয়ার পরই বুকিং নিশ্চিত হয়। প্রতিটি কোটেশনে লেখা থাকে সেটি কোন তারিখ পর্যন্ত বৈধ।",
    ),
    draft(
      "Changes after booking",
      "বুকিংয়ের পরে বদল",
      "You can ask to change the number of guests, the menu or the services. We answer with a new quotation. The change counts only after you accept it.",
      "আপনি অতিথির সংখ্যা, মেনু বা পরিষেবা বদলানোর অনুরোধ করতে পারেন। আমরা নতুন কোটেশন দিয়ে উত্তর দিই। আপনি সেটি গ্রহণ করলে তবেই বদলটি কার্যকর হয়।",
    ),
    draft(
      "Payments",
      "পেমেন্ট",
      "You can pay in cash or by UPI. A payment is counted after we have checked that it arrived, and you then get a receipt.",
      "আপনি নগদে বা ইউপিআই-এর মাধ্যমে টাকা দিতে পারেন। টাকা পৌঁছেছে কি না দেখে নেওয়ার পর পেমেন্টটি হিসাবে ধরা হয়, এবং তখন আপনি রসিদ পান।",
    ),
    draft(
      "At the event",
      "অনুষ্ঠানের দিন",
      "Please tell us in advance about allergies, venue rules, and power and water at the venue, so that we can prepare properly.",
      "অ্যালার্জি, অনুষ্ঠানস্থলের নিয়ম, এবং সেখানে বিদ্যুৎ ও জলের ব্যবস্থা সম্পর্কে দয়া করে আগেই জানাবেন, যাতে আমরা ঠিকমতো প্রস্তুতি নিতে পারি।",
    ),
  ],
  privacy: [
    draft(
      "What we keep",
      "আমরা কী রাখি",
      "Your name, email address, mobile number and password (scrambled, so nobody can read it). If you save addresses, event plans or files, we keep those too. Vendors also give us their business details, services and documents.",
      "আপনার নাম, ইমেল ঠিকানা, মোবাইল নম্বর ও পাসওয়ার্ড (এমনভাবে বদলে রাখা, যাতে কেউ পড়তে না পারেন)। আপনি ঠিকানা, অনুষ্ঠানের পরিকল্পনা বা ফাইল জমা রাখলে সেগুলোও থাকে। ভেন্ডররা তাঁদের ব্যবসার তথ্য, পরিষেবা ও নথিও দেন।",
    ),
    draft(
      "Why we keep it",
      "কেন রাখি",
      "To let you sign in, plan your event with you, send quotations and booking messages, and keep the records a business has to keep. We do not sell your details.",
      "যাতে আপনি সাইন ইন করতে পারেন, আপনার সঙ্গে অনুষ্ঠানের পরিকল্পনা করা যায়, কোটেশন ও বুকিংয়ের বার্তা পাঠানো যায়, আর ব্যবসার প্রয়োজনীয় হিসাব রাখা যায়। আমরা আপনার তথ্য বিক্রি করি না।",
    ),
    draft(
      "Who can see it",
      "কারা দেখতে পান",
      "You and the business owner. A vendor sees only what is needed for the work given to them. The companies that host our website, store files and send our emails handle the data for us so that the website can work.",
      "আপনি এবং ব্যবসার মালিক। কোনও ভেন্ডর শুধু তাঁর কাজের জন্য যেটুকু দরকার সেটুকুই দেখেন। যেসব সংস্থা আমাদের ওয়েবসাইট চালায়, ফাইল রাখে ও ইমেল পাঠায়, ওয়েবসাইট চালু রাখতে তারা আমাদের হয়ে তথ্য সামলায়।",
    ),
    draft(
      "Cookies",
      "কুকি",
      "We use cookies only to keep you signed in, to finish your registration and to remember your language. We do not use advertising cookies.",
      "আপনাকে সাইন ইন রাখতে, রেজিস্ট্রেশন শেষ করতে এবং আপনার ভাষা মনে রাখতেই আমরা কুকি ব্যবহার করি। বিজ্ঞাপনের কুকি ব্যবহার করি না।",
    ),
    draft(
      "Safety",
      "নিরাপত্তা",
      "To stop misuse, we record when and from which device an account was signed in to. Sign-in history is deleted after one year.",
      "অপব্যবহার ঠেকাতে কখন এবং কোন ডিভাইস থেকে অ্যাকাউন্টে সাইন ইন করা হয়েছে, তা আমরা লিখে রাখি। সাইন ইনের এই ইতিহাস এক বছর পরে মুছে যায়।",
    ),
    draft(
      "Your choices",
      "আপনি কী করতে পারেন",
      "You can correct your details in your account at any time, and ask us to delete the account. We then remove your personal details, but keep payment and booking records that we are required to keep.",
      "আপনার অ্যাকাউন্টে গিয়ে যেকোনও সময় তথ্য ঠিক করতে পারেন, এবং অ্যাকাউন্ট মুছে দিতে বলতে পারেন। তখন আমরা আপনার ব্যক্তিগত তথ্য সরিয়ে দিই, তবে টাকাপয়সা ও বুকিংয়ের যে হিসাব রাখা বাধ্যতামূলক, তা রেখে দিই।",
    ),
  ],
  cancellation: [
    draft(
      "How to cancel",
      "কীভাবে বাতিল করবেন",
      "Tell us as early as you can, from your account or by phone. We confirm every cancellation in writing.",
      "যত আগে সম্ভব আমাদের জানান, আপনার অ্যাকাউন্ট থেকে অথবা ফোনে। প্রতিটি বাতিল আমরা লিখিতভাবে নিশ্চিত করি।",
    ),
    draft(
      "Cancellation charge",
      "বাতিলের চার্জ",
      "A charge may apply, because food, flowers and staff are arranged before the event. We tell you the exact amount before you confirm the cancellation.",
      "অনুষ্ঠানের আগেই খাবার, ফুল ও কর্মীর ব্যবস্থা করা হয়, তাই একটি চার্জ লাগতে পারে। আপনি বাতিল নিশ্চিত করার আগেই আমরা সঠিক অঙ্কটি জানিয়ে দিই।",
    ),
    draft(
      "Refunds",
      "টাকা ফেরত",
      "What remains of your payments after the charge is returned to you. You can see each refund in your booking.",
      "চার্জ বাদ দিয়ে আপনার দেওয়া টাকার যা বাকি থাকে, তা আপনাকে ফেরত দেওয়া হয়। প্রতিটি ফেরত আপনি নিজের বুকিংয়ে দেখতে পাবেন।",
    ),
    draft(
      "Changing the date",
      "তারিখ বদল",
      "If you need another date, ask us first. If the new date is free, we can often move the booking instead of cancelling it.",
      "অন্য তারিখ দরকার হলে আগে আমাদের জিজ্ঞাসা করুন। নতুন তারিখটি খালি থাকলে অনেক সময় বাতিল না করে বুকিংটি সরিয়ে নেওয়া যায়।",
    ),
  ],
};
