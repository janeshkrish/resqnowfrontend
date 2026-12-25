/** The privacy policy and the terms, once: the phone app and the desktop website both print these words. */
export type LegalSection = { /** Links to this part of the page use this name. */ id?: string; title: string; text?: string; /** A sentence with a link to another page in it. */ link?: { before: string; to: string; name: string; after: string }; points?: Array<{ name?: string; text: string }> };

// Change these dates whenever the words below change.
export const PRIVACY_UPDATED = "24 December 2026";
export const TERMS_UPDATED = "23 February 2026";
export const ANALYTICS_NOTE = {
  title: "Optional Android app analytics — policy 2026-10-27",
  text: "With your permission, Android reports an installation identifier, app version, activity dates and verified account associations. Turning analytics off removes those associations and activity details after reconnecting; minimal deduplication/withdrawal records and anonymous totals remain. APK delivery sessions are counted separately without account or persistent browser identifiers; raw download-session IDs are retained for 30 days. These reports do not include microphone audio, GPS, contacts or hardware identifiers.",
};

/** The last section is followed by how to reach us. */
export const PRIVACY: LegalSection[] = [
  {
    title: "Information We Collect",
    text: "We collect information to provide better services to all our users. The types of information we collect include:",
    points: [
      { name: "Personal Information", text: "Name, email address, phone number, and vehicle details provided during registration or service requests." },
      { name: "Location Data", text: "Real-time location information to connect you with nearby technicians and track service progress." },
      { name: "Usage Data", text: "Information about how you use our platform, including service history and interactions." },
      { name: "Device Information", text: "Device type, operating system, and unique device identifiers for security and optimization." },
    ],
  },
  {
    title: "How We Use Information",
    text: "We use the information we collect for the following purposes:",
    points: [
      { text: "To facilitate roadside assistance and connect users with technicians." },
      { text: "To communicate with you regarding your service requests and account updates." },
      { text: "To improve our platform, develop new features, and ensure security." },
      { text: "To comply with legal obligations and resolve disputes." },
    ],
  },
  {
    title: "Data Sharing",
    text: "We do not sell your personal information. We may share your data with:",
    points: [
      { name: "Technicians", text: "To fulfill your service request (e.g., sharing your location and vehicle details)." },
      { name: "Service Providers", text: "Third-party vendors who assist with payment processing, hosting, and analytics." },
      { name: "Legal Requirements", text: "If required by law or to protect the rights and safety of ResQNow, our users, or the public." },
    ],
  },
  {
    id: "voice",
    title: "Talking to ResQNow-Thozhan",
    points: [
      { name: "Turning speech into text", text: "When you tap the microphone, the speech service of your phone or browser (for example Google’s) hears you and gives us the words. ResQNow does not record or keep the sound." },
      { name: "Understanding you", text: "Thozhan reads your words on your own phone, with a program ResQNow made. If you still use an older version of the app, a sentence it can’t read may be sent to an AI provider that works for us, only to understand that sentence." },
      { name: "Speaking to you", text: "The lines Thozhan says may be sent to a voice provider that turns them into sound." },
      { name: "Your request", text: "What you tell Thozhan fills in the request form. When you send the form, it is shared with your technician like any other request." },
      { name: "Help Thozhan learn (your choice)", text: "In our Android app, nothing is saved unless you say yes: Thozhan asks you first, and you can change your answer at any time in Account. On our website this is on unless you turn it off: Thozhan shows you a notice about it before anything is saved, and you can turn it off there or at any time in Account. Your answer is kept with your account, so it counts in both places. While it is on, we save what you say to Thozhan as text, with what it understood and the service, vehicle type and answers you sent, to teach Thozhan to understand people better. We never save sound. Names, phone numbers, number plates and places are taken out automatically before saving; this can miss some. It is linked to your account so that you can delete it, is not sold or used for ads, and is deleted after 12 months. When you turn it off, everything saved is deleted right away. You can also delete it at any time in Account, under Help Thozhan learn. If you are under 18, please keep it off." },
    ],
  },
  {
    title: "Data Security",
    text: "We implement industry-standard security measures to protect your data from unauthorized access, alteration, disclosure, or destruction. However, no method of transmission over the internet is 100% secure, and we cannot guarantee absolute security.",
  },
  {
    title: "User Rights",
    text: "You have the right to access, correct, or delete your personal information. You can manage your account settings within the app or contact us directly to exercise these rights.",
    link: { before: "To close your account and delete your data, use", to: "/delete-account", name: "Delete your ResQNow account", after: ". That page also lists what we delete and what is kept." },
  },
  {
    title: "Cookies",
    text: "We use cookies and similar technologies to enhance your experience, analyze usage, and remember your preferences. You can control cookie settings through your browser.",
  },
  {
    title: "Policy Updates",
    text: "We may update this Privacy Policy from time to time. We will notify you of any significant changes by posting the new policy on this page and updating the \"Last updated\" date.",
  },
  {
    title: "Contact Information",
    text: "If you have any questions about this Privacy Policy, please contact us:",
  },
];

/** The last section is followed by how to reach us. */
export const TERMS: LegalSection[] = [
  {
    title: "Agreement to Terms",
    text: "By accessing or using the ResQNow platform, you agree to be bound by these Terms of Service and our Privacy Policy. If you do not agree to these terms, simply do not access the platform.",
  },
  {
    title: "Platform Overview",
    text: "ResQNow operates as a technology platform that connects users in need of roadside assistance with independent technicians. ResQNow is an intermediary and is not a provider of vehicle repair services. We are not a party to any agreement between users and technicians.",
  },
  {
    title: "User Responsibilities",
    points: [
      { text: "You agree to provide accurate and complete information when creating an account or requesting service." },
      { text: "You are responsible for the security of your account credentials." },
      { text: "You agree to treat technicians with respect and ensure a safe environment for service delivery." },
      { text: "You will not use the platform for any illegal or unauthorized purpose." },
    ],
  },
  {
    title: "Technician Responsibilities",
    text: "Technicians using the platform operate as independent contractors. They are responsible for:",
    points: [
      { text: "Maintaining necessary licenses, insurance, and professional standards." },
      { text: "Providing services in a timely and professional manner." },
      { text: "Adhering to the pricing and service terms agreed upon via the platform." },
    ],
  },
  {
    title: "Payments & Disputes",
    text: "Payment terms are agreed upon between the user and the technician or facilitated through the platform. ResQNow is not responsible for any payment disputes but may assist in mediation at its sole discretion.",
  },
  {
    title: "Limitation of Liability",
    text: "To the maximum extent permitted by law, ResQNow shall not be liable for any indirect, incidental, special, consequential, or punitive damages, or any loss of profits or revenues, whether incurred directly or indirectly, or any loss of data, use, goodwill, or other intangible losses, resulting from (a) your access to or use of or inability to access or use the platform; (b) any conduct or content of any third party on the platform.",
  },
  {
    title: "Account Termination",
    text: "We may terminate or suspend your account immediately, without prior notice or liability, for any reason whatsoever, including without limitation if you breach the Terms.",
  },
  {
    title: "Governing Law",
    text: "These Terms shall be governed and construed in accordance with the laws of India, without regard to its conflict of law provisions. Any disputes involving ResQNow shall be subject to the exclusive jurisdiction of the courts in Coimbatore, Tamil Nadu.",
  },
  {
    title: "Contact Information",
    text: "Questions about the Terms of Service should be sent to us at:",
  },
];

/** What closing an account means, on the page Google Play links to. */
export const DELETE_ACCOUNT_FOR = "For customers, technicians and fleet owners who use the ResQNow app or website.";
export const DELETE_ACCOUNT: LegalSection[] = [
  {
    title: "In the app",
    points: [
      { name: "Customers", text: "Account, then Privacy and security, then Delete my account." },
      { name: "Technicians and fleet owners", text: "Me, then Password and app data, then Delete my account." },
    ],
  },
  {
    title: "What we delete",
    points: [
      { name: "Customers", text: "your name, phone number, email and other details, saved vehicles, the addresses, notes, photos and voice messages of your requests, and anything Thozhan saved." },
      { name: "Technicians and fleet owners", text: "your name, phone number, email, photo and documents, services and prices, location history, reviews, and wallet and payout records." },
    ],
  },
  {
    title: "What is kept",
    points: [
      { text: "Jobs a technician did stay in the customer’s history, no longer linked to the technician’s account." },
      { text: "Razorpay, the company that handles online payments, keeps its own payment records under its own rules." },
      { name: "Customers", text: "your past jobs, bills, payments and reviews stay without your name, because the law asks us to keep bills. The place of a job is kept only to about one kilometre." },
      { name: "Customers", text: "a request that is still open has to be finished or cancelled first, and a finished one paid." },
      { name: "Technicians and fleet owners", text: "if a job is still running, we delete the account after it ends." },
    ],
  },
  {
    title: "Delete only some things",
    text: "You can keep your account and still remove a saved vehicle in My garage, or delete what Thozhan saved in Account, under Help Thozhan learn. For anything else, ask us.",
  },
];
