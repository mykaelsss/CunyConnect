// Umarbin's BMCC Sections for the demo, past, current and next Term, standing in for the CUNYfirst connection
// CUNY Connect would have in real life. Only course codes, titles, Terms and class numbers: nothing else from a
// transcript belongs here. Where the real class number is unknown, `classNumber` is left out: the seed then uses the
// Course's existing Section in that Term (the scraped catalog has Fall 2026), or creates one with `fallbackNumber`.
// `members` are the other Students in each Section, so My Sections shows familiar faces across Terms.

export type DemoMeeting = { days: string[]; start: string; end: string; room: string | null };

export type DemoSection = {
  term: string;
  subject: string;
  number: string;
  title: string;
  classNumber?: number;
  fallbackNumber?: number;
  sectionCode: string;
  mode: 'in_person' | 'online' | 'hybrid';
  meetings?: DemoMeeting[];
  members: string[];
};

/** The Student whose schedule this is. */
export const OWNER = 'demo.umarbin.siddiki@stu.bmcc.cuny.edu';

const mykael = 'demo.mykael.sicard@stu.bmcc.cuny.edu';
const azim = 'demo.azim.siddiki@stu.bmcc.cuny.edu';
const bmcc = (name: string) => `demo.${name}@stu.bmcc.cuny.edu`;
const [aaliyah, kevin, mei, diego, jasmine, andre, grace, tuan, maria, daniel, zara, robert, lena, chris, yasmin] = [
  'aaliyah.johnson', 'kevin.osei', 'mei.chen', 'diego.ramos', 'jasmine.lee', 'andre.williams', 'grace.mensah',
  'tuan.nguyen', 'maria.gonzalez', 'daniel.cohen', 'zara.ahmed', 'robert.jackson', 'lena.petrova', 'chris.taylor',
  'yasmin.haddad',
].map(bmcc);

export const SECTIONS: DemoSection[] = [
  // Fall 2025
  { term: 'Fall 2025', subject: 'ACL', number: '150', title: 'Literacy in the United States', fallbackNumber: 61501, sectionCode: '0501-LEC', mode: 'in_person', members: [grace, maria, yasmin] },
  { term: 'Fall 2025', subject: 'ENG', number: '101', title: 'English Composition', fallbackNumber: 61011, sectionCode: '1101-LEC', mode: 'in_person', members: [kevin, jasmine, daniel, lena] },
  { term: 'Fall 2025', subject: 'MAT', number: '200', title: 'Introduction to Discrete Math', fallbackNumber: 62001, sectionCode: '0901-LEC', mode: 'in_person', members: [kevin, mei, tuan, azim] },
  { term: 'Fall 2025', subject: 'MAT', number: '206', title: 'Precalculus', fallbackNumber: 62061, sectionCode: '0301-LEC', mode: 'in_person', members: [mei, diego, chris] },
  { term: 'Fall 2025', subject: 'SOC', number: '100', title: 'Introduction to Sociology', fallbackNumber: 61001, sectionCode: '0701-LEC', mode: 'online', members: [aaliyah, zara, robert] },
  // Spring 2026
  { term: 'Spring 2026', subject: 'CIS', number: '272', title: 'Introduction to Mobile App Dev', fallbackNumber: 52721, sectionCode: '1401-LEC', mode: 'in_person', members: [mykael, andre, tuan, kevin] },
  { term: 'Spring 2026', subject: 'CSC', number: '111', title: 'Introduction to Programming', fallbackNumber: 51111, sectionCode: '0201-LEC', mode: 'in_person', members: [azim, mei, diego, daniel, kevin] },
  { term: 'Spring 2026', subject: 'ENG', number: '201H', title: 'Intro to Literature (Honors)', fallbackNumber: 52011, sectionCode: '0601-LEC', mode: 'in_person', members: [jasmine, lena] },
  { term: 'Spring 2026', subject: 'LAT', number: '130', title: 'History Of Latin America', fallbackNumber: 51301, sectionCode: '0801-LEC', mode: 'online', members: [maria, diego, yasmin] },
  { term: 'Spring 2026', subject: 'SPE', number: '100', title: 'Fund of Public Speaking', fallbackNumber: 51002, sectionCode: '1001-LEC', mode: 'in_person', members: [aaliyah, grace, chris] },
  // Fall 2026 (current)
  { term: 'Fall 2026', subject: 'CSC', number: '500', title: 'AI Innovation Challenge', classNumber: 50000, sectionCode: '01-LEC', mode: 'in_person', members: [mykael, azim] },
  { term: 'Fall 2026', subject: 'CIS', number: '316', title: 'Introduction Digital Forensics', fallbackNumber: 43161, sectionCode: '0401-LEC', mode: 'in_person', members: [andre, robert, zara] },
  { term: 'Fall 2026', subject: 'CSC', number: '211H', title: 'Adv Programming Tech (Honors)', fallbackNumber: 42111, sectionCode: '0101-LEC', mode: 'in_person', members: [mei, kevin, azim] },
  { term: 'Fall 2026', subject: 'CSC', number: '231', title: 'Disc Struc & Applic Comp Sci', fallbackNumber: 42311, sectionCode: '0501-LEC', mode: 'in_person', members: [mykael, tuan, daniel, diego] },
  { term: 'Fall 2026', subject: 'PHY', number: '215H', title: 'University Physics I (Honors)', fallbackNumber: 42151, sectionCode: '0201-LEC', mode: 'in_person', members: [chris, lena] },
  // Spring 2027 (next), from Umarbin's registered schedule
  { term: 'Spring 2027', subject: 'CIS', number: '395', title: 'Database Systems I', classNumber: 33880, sectionCode: 'LEC', mode: 'online', members: [azim, andre, zara] },
  {
    term: 'Spring 2027', subject: 'CSC', number: '215', title: 'Fund. of Computer Systems', classNumber: 18235, sectionCode: 'LEC', mode: 'in_person',
    meetings: [
      { days: ['Tu'], start: '17:25', end: '19:05', room: 'Fiterman 508' },
      { days: ['Th'], start: '17:25', end: '19:05', room: 'Fiterman 904' },
    ],
    members: [azim, kevin, tuan, daniel],
  },
  {
    term: 'Spring 2027', subject: 'CSC', number: '331H', title: 'Data Structures (Honors)', classNumber: 18220, sectionCode: 'LAB', mode: 'in_person',
    meetings: [
      { days: ['Tu'], start: '11:00', end: '12:15', room: 'Fiterman 708' },
      { days: ['Th'], start: '10:00', end: '12:15', room: 'Fiterman 708' },
    ],
    members: [mykael, mei, jasmine],
  },
  {
    term: 'Spring 2027', subject: 'CSC', number: '331H', title: 'Data Structures (Honors)', classNumber: 19649, sectionCode: 'LEC', mode: 'in_person',
    meetings: [{ days: ['Tu'], start: '10:00', end: '10:50', room: 'Fiterman 708' }],
    members: [mykael, mei, jasmine],
  },
  {
    term: 'Spring 2027', subject: 'CSC', number: '350', title: 'Software Development', classNumber: 18219, sectionCode: 'LEC', mode: 'online',
    meetings: [{ days: ['Tu', 'Th'], start: '19:35', end: '21:50', room: null }],
    members: [mykael, azim, kevin, diego],
  },
];
