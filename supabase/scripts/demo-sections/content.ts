// Umarbin's BMCC Sections for the demo, past, current and next Term, standing in for the CUNYfirst connection
// CUNY Connect would have in real life. Only course codes, titles, Terms and class numbers: nothing else from a
// transcript belongs here. Where the real class number is unknown, `classNumber` is left out: the seed then uses the
// Course's existing Section in that Term (the scraped catalog has Fall 2026), or creates one with `fallbackNumber`.
// Instructors and the meeting times of past and current Sections are made up for the demo; the seed only fills
// them in where a Section has none. `members` are the other Students in each Section, so My Sections shows familiar faces across Terms.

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
  /** Made up for the demo. */
  instructor?: string;
  meetings?: DemoMeeting[];
  members: string[];
};

/** The Student whose schedule this is. */
export const OWNER = 'demo.umarbin.siddiki@stu-mail.bmcc.cuny.edu';

const mykael = 'demo.mykael.sicard@stu-mail.bmcc.cuny.edu';
const azim = 'demo.azim.siddiki@stu-mail.bmcc.cuny.edu';
const bmcc = (name: string) => `demo.${name}@stu-mail.bmcc.cuny.edu`;
const [aaliyah, kevin, mei, diego, jasmine, andre, grace, tuan, maria, daniel, zara, robert, lena, chris, yasmin] = [
  'aaliyah.johnson', 'kevin.osei', 'mei.chen', 'diego.ramos', 'jasmine.lee', 'andre.williams', 'grace.mensah',
  'tuan.nguyen', 'maria.gonzalez', 'daniel.cohen', 'zara.ahmed', 'robert.jackson', 'lena.petrova', 'chris.taylor',
  'yasmin.haddad',
].map(bmcc);

export const SECTIONS: DemoSection[] = [
  // Fall 2025
  { term: 'Fall 2025', subject: 'ACL', number: '150', title: 'Literacy in the United States', fallbackNumber: 61501, sectionCode: '0501-LEC', mode: 'in_person', instructor: 'Prof. Renee Castillo', meetings: [{ days: ['Mo', 'We'], start: '10:00', end: '11:15', room: 'Chambers 412' }], members: [grace, maria, yasmin] },
  { term: 'Fall 2025', subject: 'ENG', number: '101', title: 'English Composition', fallbackNumber: 61011, sectionCode: '1101-LEC', mode: 'in_person', instructor: 'Prof. Owen Hartley', meetings: [{ days: ['Tu', 'Th'], start: '09:00', end: '10:15', room: 'Chambers 306' }], members: [kevin, jasmine, daniel, lena] },
  { term: 'Fall 2025', subject: 'MAT', number: '200', title: 'Introduction to Discrete Math', fallbackNumber: 62001, sectionCode: '0901-LEC', mode: 'in_person', instructor: 'Dr. Lila Moreno', meetings: [{ days: ['Mo', 'We'], start: '12:00', end: '13:40', room: 'Fiterman 1002' }], members: [kevin, mei, tuan, azim] },
  { term: 'Fall 2025', subject: 'MAT', number: '206', title: 'Precalculus', fallbackNumber: 62061, sectionCode: '0301-LEC', mode: 'in_person', instructor: 'Prof. Samuel Okoye', meetings: [{ days: ['Tu', 'Th'], start: '11:00', end: '12:40', room: 'Chambers N651' }], members: [mei, diego, chris] },
  { term: 'Fall 2025', subject: 'SOC', number: '100', title: 'Introduction to Sociology', fallbackNumber: 61001, sectionCode: '0701-LEC', mode: 'online', instructor: 'Dr. Ines Varga', members: [aaliyah, zara, robert] },
  // Spring 2026
  { term: 'Spring 2026', subject: 'CIS', number: '272', title: 'Introduction to Mobile App Dev', fallbackNumber: 52721, sectionCode: '1401-LEC', mode: 'in_person', instructor: 'Dr. Kenji Tanaka', meetings: [{ days: ['Mo', 'We'], start: '14:00', end: '15:40', room: 'Fiterman 1202' }], members: [mykael, andre, tuan, kevin] },
  { term: 'Spring 2026', subject: 'CSC', number: '111', title: 'Introduction to Programming', fallbackNumber: 51111, sectionCode: '0201-LEC', mode: 'in_person', instructor: 'Prof. Alana Brooks', meetings: [{ days: ['Tu', 'Th'], start: '10:00', end: '11:40', room: 'Fiterman 1001' }], members: [azim, mei, diego, daniel, kevin] },
  { term: 'Spring 2026', subject: 'ENG', number: '201H', title: 'Intro to Literature (Honors)', fallbackNumber: 52011, sectionCode: '0601-LEC', mode: 'in_person', instructor: 'Prof. Miriam Feld', meetings: [{ days: ['Mo', 'We'], start: '09:00', end: '10:15', room: 'Chambers 721' }], members: [jasmine, lena] },
  { term: 'Spring 2026', subject: 'LAT', number: '130', title: 'History Of Latin America', fallbackNumber: 51301, sectionCode: '0801-LEC', mode: 'online', instructor: 'Dr. Rafael Ibarra', members: [maria, diego, yasmin] },
  { term: 'Spring 2026', subject: 'SPE', number: '100', title: 'Fund of Public Speaking', fallbackNumber: 51002, sectionCode: '1001-LEC', mode: 'in_person', instructor: 'Prof. Dana Whitfield', meetings: [{ days: ['Fr'], start: '10:00', end: '12:40', room: 'Chambers S601' }], members: [aaliyah, grace, chris] },
  // Fall 2026 (current)
  { term: 'Fall 2026', subject: 'CSC', number: '500', title: 'AI Innovation Challenge', classNumber: 50000, sectionCode: '01-LEC', mode: 'in_person', instructor: 'Dr. Priya Raman', meetings: [{ days: ['Fr'], start: '13:00', end: '15:30', room: 'Fiterman 1301' }], members: [mykael, azim] },
  { term: 'Fall 2026', subject: 'CIS', number: '316', title: 'Introduction Digital Forensics', fallbackNumber: 43161, sectionCode: '0401-LEC', mode: 'in_person', instructor: 'Prof. Victor Lindqvist', meetings: [{ days: ['Mo', 'We'], start: '17:00', end: '18:15', room: 'Fiterman 1205' }], members: [andre, robert, zara] },
  { term: 'Fall 2026', subject: 'CSC', number: '211H', title: 'Adv Programming Tech (Honors)', fallbackNumber: 42111, sectionCode: '0101-LEC', mode: 'in_person', instructor: 'Dr. Helena Duarte', meetings: [{ days: ['Tu', 'Th'], start: '12:30', end: '14:10', room: 'Fiterman 1003' }], members: [mei, kevin, azim] },
  { term: 'Fall 2026', subject: 'CSC', number: '231', title: 'Disc Struc & Applic Comp Sci', fallbackNumber: 42311, sectionCode: '0501-LEC', mode: 'in_person', instructor: 'Prof. Marcus Lee-Grant', meetings: [{ days: ['Mo', 'We'], start: '10:00', end: '11:40', room: 'Fiterman 902' }], members: [mykael, tuan, daniel, diego] },
  { term: 'Fall 2026', subject: 'PHY', number: '215H', title: 'University Physics I (Honors)', fallbackNumber: 42151, sectionCode: '0201-LEC', mode: 'in_person', instructor: 'Dr. Oluwaseun Adeyemi', meetings: [{ days: ['Tu', 'Th'], start: '14:30', end: '16:10', room: 'Fiterman 803' }], members: [chris, lena] },
  // Spring 2027 (next), from Umarbin's registered schedule
  { term: 'Spring 2027', subject: 'CIS', number: '395', title: 'Database Systems I', classNumber: 33880, sectionCode: 'LEC', mode: 'online', instructor: 'Prof. Evelyn Whitaker', members: [azim, andre, zara] },
  {
    term: 'Spring 2027', subject: 'CSC', number: '215', title: 'Fund. of Computer Systems', classNumber: 18235, sectionCode: 'LEC', mode: 'in_person', instructor: 'Dr. Tomas Reyes-Lin',
    meetings: [
      { days: ['Tu'], start: '17:25', end: '19:05', room: 'Fiterman 508' },
      { days: ['Th'], start: '17:25', end: '19:05', room: 'Fiterman 904' },
    ],
    members: [azim, kevin, tuan, daniel],
  },
  {
    term: 'Spring 2027', subject: 'CSC', number: '331H', title: 'Data Structures (Honors)', classNumber: 18220, sectionCode: 'LAB', mode: 'in_person', instructor: 'Dr. Ana Kowalski',
    meetings: [
      { days: ['Tu'], start: '11:00', end: '12:15', room: 'Fiterman 708' },
      { days: ['Th'], start: '10:00', end: '12:15', room: 'Fiterman 708' },
    ],
    members: [mykael, mei, jasmine],
  },
  {
    term: 'Spring 2027', subject: 'CSC', number: '331H', title: 'Data Structures (Honors)', classNumber: 19649, sectionCode: 'LEC', mode: 'in_person', instructor: 'Dr. Ana Kowalski',
    meetings: [{ days: ['Tu'], start: '10:00', end: '10:50', room: 'Fiterman 708' }],
    members: [mykael, mei, jasmine],
  },
  {
    term: 'Spring 2027', subject: 'CSC', number: '350', title: 'Software Development', classNumber: 18219, sectionCode: 'LEC', mode: 'online', instructor: 'Prof. Jonah Mercer',
    meetings: [{ days: ['Tu', 'Th'], start: '19:35', end: '21:50', room: null }],
    members: [mykael, azim, kevin, diego],
  },
];

/** Fictional BMCC Students who fill each Section out to a class-sized roster. Photos are randomuser.me portraits. */
export type ExtraStudent = { email: string; name: string; major: string; classYear: number; photo: string };

const majors = [
  'Computer Science', 'Computer Information Systems', 'Business Administration', 'Liberal Arts', 'Nursing',
  'Accounting', 'Criminal Justice', 'Psychology', 'Engineering Science', 'Mathematics', 'Biology', 'Media Arts',
];

export const EXTRA_STUDENTS: ExtraStudent[] = (
  [
    ['Renata Flores', 'women/1'], ['Marcus Bennett', 'men/2'], ['Ayesha Rahman', 'women/3'], ['Jamal Carter', 'men/4'],
    ['Nina Kowalski', 'women/5'], ['Omar Farouk', 'men/6'], ['Priscilla Owusu', 'women/7'], ['Ethan Brooks', 'men/8'],
    ['Leila Haddadi', 'women/9'], ['Jonah Feldman', 'men/10'], ['Camila Ortiz', 'women/11'], ['Malik Thompson', 'men/12'],
    ['Hannah Kim', 'women/13'], ['Victor Morales', 'men/14'], ['Mariam Kone', 'women/15'], ['Ryan O\'Connor', 'men/16'],
    ['Isabella Rossi', 'women/17'], ['Samir Patel', 'men/18'], ['Chloe Martin', 'women/19'], ['Darius Green', 'men/20'],
    ['Amara Nwosu', 'women/21'], ['Lucas Silva', 'men/22'], ['Elif Yilmaz', 'women/23'], ['Brandon Lee', 'men/24'],
    ['Gabriela Cruz', 'women/25'], ['Hassan Ali', 'men/26'], ['Tiana Brown', 'women/27'], ['Nikolai Ivanov', 'men/28'],
    ['Rosa Delgado', 'women/29'], ['Jason Wu', 'men/30'], ['Keisha Robinson', 'women/31'], ['Mateo Herrera', 'men/32'],
    ['Anjali Sharma', 'women/33'], ['Tyrone Davis', 'men/34'], ['Valentina Romero', 'women/35'], ['Kofi Boateng', 'men/36'],
  ] as const
).map(([name, photo], index) => ({
  email: bmcc(name.toLowerCase().replace(/'/g, '').replace(' ', '.')),
  name,
  major: majors[index % majors.length],
  classYear: 2027 + (index % 2),
  photo,
}));

/** Every Section ends up with this many Students, the signed-in one included. */
export const CLASS_SIZE = { min: 20, max: 30 };
