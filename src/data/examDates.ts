/* When each exam is, for the home page's exam tracker (src/components/exams/). This is the only file to edit when
   Pearson publishes a timetable or changes one; no other code needs to know.

   Where the dates come from: Pearson's own "International Advanced Levels" timetable PDFs, FINAL versions only, at
   https://qualifications.pearson.com/en/support/support-topics/exams/exam-timetables.html

   To add a session: copy a whole block below, change its name, year, links and dates, and keep the newest last.
   Each exam is one line, in the words Pearson's timetable uses:

       ['Mon 18 Jan', 'morning', 'WBI14', '1h 45m'],
         day           morning or  paper     how long
                       afternoon   code

   - The weekday is there to catch typing mistakes: the build stops if 18 January isn't a Monday that year, if a
     paper code isn't one of the site's units, or if a paper is listed twice in a session.
   - Only put in units the site covers. A unit with no exam in a session is left out (October has no FP or D1 papers).
   - `checked` is the day someone last compared every line with Pearson's PDF. Students see it.
   - `results` is the day results go to students, from
     https://qualifications.pearson.com/en/support/support-topics/results-certification/key-dates-for-results.html
     Leave it out until Pearson publishes it.
   - There are no start times here on purpose. Pearson sets them country by country, and a school may start up to 30
     minutes either side, so the tracker lets students type in their own. */

export type ExamRow = readonly [day: string, session: 'morning' | 'afternoon', code: string, length: string];

export interface ExamSeries {
  id: string;         // never change it once it's live: it's saved with what students picked
  name: string;
  short: string;      // for a narrow screen
  year: number;
  results?: string;   // YYYY-MM-DD
  timetable: string;  // Pearson's PDF
  checked: string;    // YYYY-MM-DD
  exams: readonly ExamRow[];
}

const PDFS = 'https://qualifications.pearson.com/content/dam/pdf/Support/Examination-timetables-for-International-Advanced-Levels';

export const EXAM_SERIES: readonly ExamSeries[] = [
  {
    id: 'jan-2027', name: 'January 2027', short: 'Jan 2027', year: 2027,
    results: '2027-03-04',
    timetable: `${PDFS}/ial-january-2027-final.pdf`,
    checked: '2027-01-01',
    exams: [
      ['Fri 8 Jan', 'morning', 'WMA11', '1h 30m'],
      ['Fri 8 Jan', 'afternoon', 'WBI11', '1h 30m'],
      ['Mon 11 Jan', 'morning', 'WCH11', '1h 30m'],
      ['Mon 11 Jan', 'afternoon', 'WPH11', '1h 30m'],
      ['Tue 12 Jan', 'morning', 'WBI12', '1h 30m'],
      ['Tue 12 Jan', 'afternoon', 'WCH12', '1h 30m'],
      ['Tue 12 Jan', 'afternoon', 'WST01', '1h 30m'],
      ['Wed 13 Jan', 'afternoon', 'WMA12', '1h 30m'],
      ['Wed 13 Jan', 'afternoon', 'WPH12', '1h 30m'],
      ['Thu 14 Jan', 'morning', 'WBI13', '1h 20m'],
      ['Thu 14 Jan', 'morning', 'WME01', '1h 30m'],
      ['Thu 14 Jan', 'afternoon', 'WCH13', '1h 20m'],
      ['Thu 14 Jan', 'afternoon', 'WFM01', '1h 30m'],
      ['Fri 15 Jan', 'afternoon', 'WMA13', '1h 30m'],
      ['Fri 15 Jan', 'afternoon', 'WPH13', '1h 20m'],
      ['Mon 18 Jan', 'morning', 'WBI14', '1h 45m'],
      ['Mon 18 Jan', 'afternoon', 'WCH14', '1h 45m'],
      ['Mon 18 Jan', 'afternoon', 'WST02', '1h 30m'],
      ['Tue 19 Jan', 'morning', 'WMA14', '1h 30m'],
      ['Tue 19 Jan', 'afternoon', 'WDM11', '1h 30m'],
      ['Tue 19 Jan', 'afternoon', 'WPH14', '1h 45m'],
      ['Wed 20 Jan', 'morning', 'WBI15', '1h 45m'],
      ['Wed 20 Jan', 'morning', 'WFM02', '1h 30m'],
      ['Wed 20 Jan', 'afternoon', 'WME02', '1h 30m'],
      ['Thu 21 Jan', 'morning', 'WCH15', '1h 45m'],
      ['Thu 21 Jan', 'afternoon', 'WFM03', '1h 30m'],
      ['Thu 21 Jan', 'afternoon', 'WPH15', '1h 45m'],
      ['Fri 22 Jan', 'morning', 'WBI16', '1h 20m'],
      ['Fri 22 Jan', 'afternoon', 'WCH16', '1h 20m'],
      ['Fri 22 Jan', 'afternoon', 'WST03', '1h 30m'],
      ['Mon 25 Jan', 'morning', 'WPH16', '1h 20m'],
      ['Mon 25 Jan', 'afternoon', 'WME03', '1h 30m'],
    ],
  },
  {
    id: 'summer-2027', name: 'Summer 2027', short: 'Summer 2027', year: 2027,
    results: '2027-08-12',
    timetable: `${PDFS}/ial-summer-2027-final.pdf`,
    checked: '2027-01-01',
    exams: [
      ['Tue 4 May', 'afternoon', 'WBI11', '1h 30m'],
      ['Wed 5 May', 'afternoon', 'WCH11', '1h 30m'],
      ['Thu 6 May', 'afternoon', 'WMA11', '1h 30m'],
      ['Fri 7 May', 'morning', 'WPH11', '1h 30m'],
      ['Fri 7 May', 'afternoon', 'WST01', '1h 30m'],
      ['Mon 10 May', 'afternoon', 'WCH12', '1h 30m'],
      ['Tue 11 May', 'afternoon', 'WMA12', '1h 30m'],
      ['Wed 12 May', 'afternoon', 'WPH12', '1h 30m'],
      ['Thu 13 May', 'afternoon', 'WME01', '1h 30m'],
      ['Fri 14 May', 'afternoon', 'WBI12', '1h 30m'],
      ['Wed 19 May', 'afternoon', 'WPH13', '1h 20m'],
      ['Thu 20 May', 'afternoon', 'WBI13', '1h 20m'],
      ['Fri 21 May', 'afternoon', 'WCH13', '1h 20m'],
      ['Mon 24 May', 'afternoon', 'WBI14', '1h 45m'],
      ['Tue 25 May', 'afternoon', 'WMA13', '1h 30m'],
      ['Wed 26 May', 'afternoon', 'WCH14', '1h 45m'],
      ['Thu 27 May', 'afternoon', 'WFM01', '1h 30m'],
      ['Fri 28 May', 'afternoon', 'WPH14', '1h 45m'],
      ['Tue 1 Jun', 'afternoon', 'WDM11', '1h 30m'],
      ['Wed 2 Jun', 'morning', 'WCH15', '1h 45m'],
      ['Wed 2 Jun', 'afternoon', 'WST02', '1h 30m'],
      ['Thu 3 Jun', 'morning', 'WPH15', '1h 45m'],
      ['Thu 3 Jun', 'afternoon', 'WFM02', '1h 30m'],
      ['Fri 4 Jun', 'morning', 'WBI15', '1h 45m'],
      ['Fri 4 Jun', 'afternoon', 'WME02', '1h 30m'],
      ['Mon 7 Jun', 'afternoon', 'WMA14', '1h 30m'],
      ['Tue 8 Jun', 'morning', 'WPH16', '1h 20m'],
      ['Tue 8 Jun', 'afternoon', 'WFM03', '1h 30m'],
      ['Wed 9 Jun', 'morning', 'WBI16', '1h 20m'],
      ['Wed 9 Jun', 'afternoon', 'WST03', '1h 30m'],
      ['Thu 10 Jun', 'afternoon', 'WCH16', '1h 20m'],
      ['Thu 10 Jun', 'afternoon', 'WME03', '1h 30m'],
    ],
  },
  {
    id: 'oct-2027', name: 'October 2027', short: 'Oct 2027', year: 2027,
    timetable: `${PDFS}/ial-october2027-final.pdf`,
    checked: '2027-01-01',
    exams: [
      ['Fri 8 Oct', 'afternoon', 'WPH11', '1h 30m'],
      ['Mon 11 Oct', 'morning', 'WMA11', '1h 30m'],
      ['Mon 11 Oct', 'afternoon', 'WCH11', '1h 30m'],
      ['Tue 12 Oct', 'afternoon', 'WBI11', '1h 30m'],
      ['Wed 13 Oct', 'morning', 'WCH12', '1h 30m'],
      ['Wed 13 Oct', 'afternoon', 'WME01', '1h 30m'],
      ['Thu 14 Oct', 'afternoon', 'WPH12', '1h 30m'],
      ['Fri 15 Oct', 'morning', 'WMA12', '1h 30m'],
      ['Fri 15 Oct', 'afternoon', 'WBI12', '1h 30m'],
      ['Mon 18 Oct', 'afternoon', 'WPH13', '1h 20m'],
      ['Tue 19 Oct', 'morning', 'WST01', '1h 30m'],
      ['Tue 19 Oct', 'afternoon', 'WBI13', '1h 20m'],
      ['Wed 20 Oct', 'morning', 'WCH13', '1h 20m'],
      ['Wed 20 Oct', 'afternoon', 'WPH14', '1h 45m'],
      ['Thu 21 Oct', 'afternoon', 'WMA13', '1h 30m'],
      ['Fri 22 Oct', 'morning', 'WME02', '1h 30m'],
      ['Fri 22 Oct', 'afternoon', 'WCH14', '1h 45m'],
      ['Mon 25 Oct', 'morning', 'WBI14', '1h 45m'],
      ['Tue 26 Oct', 'morning', 'WCH15', '1h 45m'],
      ['Tue 26 Oct', 'afternoon', 'WST02', '1h 30m'],
      ['Wed 27 Oct', 'afternoon', 'WBI15', '1h 45m'],
      ['Thu 28 Oct', 'afternoon', 'WMA14', '1h 30m'],
      ['Fri 29 Oct', 'morning', 'WPH15', '1h 45m'],
      ['Fri 29 Oct', 'afternoon', 'WBI16', '1h 20m'],
      ['Mon 1 Nov', 'morning', 'WCH16', '1h 20m'],
      ['Tue 2 Nov', 'morning', 'WPH16', '1h 20m'],
    ],
  },
];

/** Pearson's page of start times, country by country. */
export const START_TIMES_URL = 'https://qualifications.pearson.com/en/support/support-topics/exams/exam-timetables/international-start-times.html';
