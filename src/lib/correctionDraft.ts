/* Checks a correction before it's posted. Client-side only; pipeline/contribute.py stays the authority. */
import { paperPage, type ContributionDraft } from './contribute.ts';

export interface CorrectionInput {
  paper: string; part: string; what: string; answer: string; topics: string; details: string; credit: string; name: string;
}
export function makeCorrectionDraft(input: CorrectionInput): ContributionDraft {
  const types = ["The MCQ answer is wrong", "The topic tags are wrong", "A picture is cut off, missing or wrong", "The mark scheme doesn't match the question", "Something else"];
  const credits = ["My GitHub username", "The name below", "Don't credit me"];
  const { paper, part, question } = normalizeCorrectionContext(input.paper, input.part);
  const details = input.details.trim();
  const topics = input.what === types[1] ? input.topics.trim() : "";
  const answer = input.what === types[0] ? input.answer : "";
  const name = input.credit === credits[1] ? input.name.trim() : "";
  if (!types.includes(input.what) || !credits.includes(input.credit) || !details || details.length > 1000 || topics.length > 160 || name.length > 40) throw new Error("Check the required fields.");
  if (input.what === types[0] && !/^[A-D]$/.test(answer)) throw new Error("Choose the corrected MCQ answer.");
  if (input.what === types[1] && !topics) throw new Error("Enter the corrected topic codes.");
  if (input.credit === credits[1] && !name) throw new Error("Enter the name to credit.");
  return { title: `Fix: ${paper} ${part}`, fields: [["Paper", paper], ["Question or part", part], ["What's wrong?", input.what],
    ["Correct MCQ answer", answer], ["Correct topics", topics], ["Tell us more", details], ["Page", paperPage(paper, question)],
    ["Credit", input.credit], ["Name to show", name]] };
}

export function normalizeCorrectionContext(paper: string,part: string) {
 const id=paper.trim().toUpperCase(),label=part.trim().toLowerCase();
 if(!/^W[A-Z]{2}\d{2}_\d{4}_\d{2}(?:_[A-Z])?$/.test(id))throw Error("Enter a paper code such as WPH11_2019_01.");
 if(!/^[1-9]\d{0,2}(?:\([a-z]{1,6}\))*$/.test(label))throw Error("Enter a question or part such as 3 or 12(b)(i).");
 return {paper:id,part:label,question:Number(label.match(/^\d+/)![0])};
}
