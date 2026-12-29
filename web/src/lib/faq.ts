// A custom FAQ is stored as question "type your own" with the couple's wording
// in customQuestion (the mobile app reads the same shape). Always show it
// through faqQuestion.

export const CUSTOM_QUESTION_KEY = "type your own";

export type Faq = { question: string; answer: string; customQuestion?: string };

export const faqQuestion = (faq: Faq): string =>
    faq.question === CUSTOM_QUESTION_KEY ? faq.customQuestion || "" : faq.question;
