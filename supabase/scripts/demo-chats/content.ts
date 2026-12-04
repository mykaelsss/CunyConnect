// What the demo chats say: a few fictional Students, the Sections they share, and the messages in their Section Chats
// and Direct Messages. Plain data, like a Rails fixtures file, so scripts/seed-demo-chats.ts can load it into
// Supabase and Stream and tests/demo-chats.test.ts can check it hangs together. Everyone here is made up.
//
// Issue #11 seeds the wider demo (about 30 Students, Posts, the demo Transfer Student). Add Students and Sections
// here when they should have chat history; the seed script picks them up.

export type StudentType = 'freshman' | 'transfer' | 'international' | 'returning_adult' | 'student_parent';

export type DemoStudent = {
  email: string; // must end in cuny.edu, like every Student's
  campus: 'HTR' | 'BMCC';
  name: string;
  major: string;
  classYear: number;
  bio: string;
  studentType: StudentType;
  transferredFrom?: 'HTR' | 'BMCC';
};

/** A Section by its Campus, Term and class number: the same three things its Section Chat id is made from. */
export type DemoSection = { campus: 'HTR' | 'BMCC'; term: string; classNumber: number; label: string };

/** One message. `minutesAgo` sets its time, so the chat reads as a conversation from the last couple of days. */
export type DemoMessage = { from: StudentKey; text: string; minutesAgo: number };

/** The two Students seed.sql creates, who sign in with password cuny-connect-local. They join the demo chats too. */
const signInStudents = {
  test: { email: 'test.student@hunter.cuny.edu', campus: 'HTR' },
  other: { email: 'other.student@stu.bmcc.cuny.edu', campus: 'BMCC' },
} as const;

/** Demo-only Students. The `demo.` emails make them easy to find, and no codes are ever sent to them. */
const demoStudents = {
  priya: {
    email: 'demo.priya.natarajan@hunter.cuny.edu',
    campus: 'HTR',
    name: 'Priya Natarajan',
    major: 'Psychology',
    classYear: 2029,
    bio: 'First year, commuting from Queens. Ask me about the best study spots in the library.',
    studentType: 'freshman',
  },
  marcus: {
    email: 'demo.marcus.bell@hunter.cuny.edu',
    campus: 'HTR',
    name: 'Marcus Bell',
    major: 'Computer Science',
    classYear: 2027,
    bio: 'Transferred from BMCC this fall. Happy to talk about the transfer process.',
    studentType: 'transfer',
    transferredFrom: 'BMCC',
  },
  sofia: {
    email: 'demo.sofia.alvarez@hunter.cuny.edu',
    campus: 'HTR',
    name: 'Sofia Alvarez',
    major: 'English',
    classYear: 2028,
    bio: 'Writer, coffee enthusiast, and part-time tutor at the Reading/Writing Center.',
    studentType: 'freshman',
  },
  jordan: {
    email: 'demo.jordan.kim@hunter.cuny.edu',
    campus: 'HTR',
    name: 'Jordan Kim',
    major: 'Economics',
    classYear: 2028,
    bio: 'Originally from Seoul. Always looking for people to practice English and Korean with.',
    studentType: 'international',
  },
  aaliyah: {
    email: 'demo.aaliyah.johnson@stu.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Aaliyah Johnson',
    major: 'Computer Science',
    classYear: 2027,
    bio: 'Planning to transfer to a four-year CS program. Building apps on the weekends.',
    studentType: 'freshman',
  },
  kevin: {
    email: 'demo.kevin.osei@stu.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Kevin Osei',
    major: 'Liberal Arts',
    classYear: 2028,
    bio: 'Back in school after ten years working in retail. Night classes and lots of coffee.',
    studentType: 'returning_adult',
  },
  mei: {
    email: 'demo.mei.chen@stu.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Mei Chen',
    major: 'Mathematics',
    classYear: 2027,
    bio: 'Math tutor in the learning center. Statistics is my favorite thing to explain.',
    studentType: 'international',
  },
  diego: {
    email: 'demo.diego.ramos@stu.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Diego Ramos',
    major: 'Business Administration',
    classYear: 2028,
    bio: 'Dad of a very energetic four-year-old. I do my homework after bedtime.',
    studentType: 'student_parent',
  },
} satisfies Record<string, DemoStudent>;

export type StudentKey = keyof typeof signInStudents | keyof typeof demoStudents;

export const SIGN_IN_STUDENTS: Record<keyof typeof signInStudents, { email: string; campus: 'HTR' | 'BMCC' }> =
  signInStudents;
export const DEMO_STUDENTS: Record<keyof typeof demoStudents, DemoStudent> = demoStudents;

const HOUR = 60;
const DAY = 24 * HOUR;

export type DemoSectionChat = { section: DemoSection; members: StudentKey[]; messages: DemoMessage[] };

/** Fall 2026 Sections from seeds/global-search.sql, each with the Students enrolled in it and its chat history. */
export const SECTION_CHATS: DemoSectionChat[] = [
  {
    section: { campus: 'HTR', term: 'Fall 2026', classNumber: 6039, label: 'PSYCH 10000' },
    members: ['test', 'priya', 'sofia', 'jordan', 'marcus'],
    messages: [
      { from: 'priya', text: 'Hi everyone! Is anyone else starting the study guide for the midterm?', minutesAgo: 2 * DAY },
      { from: 'jordan', text: 'Just started. Chapter 4 on memory is a lot 😅', minutesAgo: 2 * DAY - 12 },
      { from: 'sofia', text: 'I made flashcards for the key terms. Happy to share the link here tonight.', minutesAgo: 2 * DAY - 25 },
      { from: 'test', text: 'That would be amazing, thank you!', minutesAgo: 2 * DAY - 31 },
      { from: 'marcus', text: 'Should we do a group study session before the exam? Library 4th floor has free rooms.', minutesAgo: DAY + 3 * HOUR },
      { from: 'priya', text: "I'm in! Thursday after class works for me.", minutesAgo: DAY + 2 * HOUR },
      { from: 'jordan', text: 'Thursday works. Can someone explain the difference between classical and operant conditioning in one sentence?', minutesAgo: DAY + HOUR },
      { from: 'sofia', text: 'Classical: you learn that two things go together (bell → food). Operant: you learn from what happens after you act (do homework → good grade).', minutesAgo: DAY + 40 },
      { from: 'jordan', text: 'Okay that actually clicked. Thanks Sofia!', minutesAgo: DAY + 35 },
      { from: 'test', text: 'See you all Thursday. I booked room 412 from 4 to 6 📚', minutesAgo: 3 * HOUR },
    ],
  },
  {
    section: { campus: 'HTR', term: 'Fall 2026', classNumber: 6018, label: 'CSCI 12700' },
    members: ['test', 'marcus', 'jordan', 'priya'],
    messages: [
      { from: 'marcus', text: 'Anyone stuck on project 3? My loop never stops 🙃', minutesAgo: DAY + 5 * HOUR },
      { from: 'jordan', text: 'Check that you update the counter inside the loop. That got me too.', minutesAgo: DAY + 4 * HOUR },
      { from: 'marcus', text: "That was it. I was updating a copy of it. Thanks!", minutesAgo: DAY + 4 * HOUR - 10 },
      { from: 'priya', text: 'Is the lab on Friday in person or online this week?', minutesAgo: 9 * HOUR },
      { from: 'test', text: 'In person, same room as usual.', minutesAgo: 8 * HOUR },
      { from: 'priya', text: 'Perfect, thank you!', minutesAgo: 8 * HOUR - 5 },
      { from: 'jordan', text: 'Tutoring hours this week are Tuesday and Wednesday, 2 to 4, if anyone wants help before the deadline.', minutesAgo: 90 },
    ],
  },
  {
    section: { campus: 'HTR', term: 'Fall 2026', classNumber: 8919, label: 'ENGL 12000' },
    members: ['test', 'sofia', 'priya'],
    messages: [
      { from: 'sofia', text: 'Peer review partners for the essay draft? I can swap with anyone this weekend.', minutesAgo: DAY + 6 * HOUR },
      { from: 'priya', text: "I'll swap with you! My thesis still needs work though 😬", minutesAgo: DAY + 5 * HOUR },
      { from: 'test', text: 'Could I join too? Three readers might be even better.', minutesAgo: DAY + 4 * HOUR },
      { from: 'sofia', text: "Of course! Let's each leave comments by Sunday night.", minutesAgo: DAY + 3 * HOUR },
      { from: 'priya', text: 'Sounds good. Reminder that the final draft is due next Tuesday.', minutesAgo: 5 * HOUR },
    ],
  },
  {
    section: { campus: 'BMCC', term: 'Fall 2026', classNumber: 26108, label: 'CSC 110' },
    members: ['other', 'aaliyah', 'mei', 'diego', 'kevin'],
    messages: [
      { from: 'aaliyah', text: 'Hey all! Does anyone want to form a study group for the programming exam?', minutesAgo: 2 * DAY + 2 * HOUR },
      { from: 'kevin', text: "Yes please. It's been a while since I've done anything like this.", minutesAgo: 2 * DAY + HOUR },
      { from: 'mei', text: "We could meet online so it's easier for everyone's schedule.", minutesAgo: 2 * DAY },
      { from: 'diego', text: 'Online would be great for me. My son goes to bed at 8, so anytime after 8:30 works.', minutesAgo: 2 * DAY - 20 },
      { from: 'other', text: 'Wednesday at 8:30pm on video? I can share my screen and we can go over practice problems.', minutesAgo: DAY + 7 * HOUR },
      { from: 'aaliyah', text: 'Wednesday works 👍', minutesAgo: DAY + 6 * HOUR },
      { from: 'kevin', text: "Quick question: what's the difference between a for loop and a while loop?", minutesAgo: DAY + 2 * HOUR },
      { from: 'mei', text: "Use for when you know how many times to repeat, and while when you repeat until something changes. Both can do the same job.", minutesAgo: DAY + HOUR },
      { from: 'kevin', text: 'That makes sense. Thank you, Mei!', minutesAgo: DAY + 50 },
      { from: 'diego', text: 'See everyone Wednesday!', minutesAgo: 4 * HOUR },
    ],
  },
  {
    section: { campus: 'BMCC', term: 'Fall 2026', classNumber: 24002, label: 'ENG 101' },
    members: ['other', 'kevin', 'diego', 'aaliyah'],
    messages: [
      { from: 'kevin', text: 'Has anyone picked a topic for the argument essay yet?', minutesAgo: DAY + 8 * HOUR },
      { from: 'aaliyah', text: "I'm writing about free public Wi-Fi in the subway.", minutesAgo: DAY + 7 * HOUR },
      { from: 'diego', text: 'Nice! I am doing affordable childcare for students.', minutesAgo: DAY + 6 * HOUR },
      { from: 'other', text: 'Both great topics. The Writing Center has drop-in hours if anyone wants feedback.', minutesAgo: DAY + 5 * HOUR },
      { from: 'kevin', text: 'Good to know. I think I will write about library hours for night students.', minutesAgo: 6 * HOUR },
    ],
  },
  {
    section: { campus: 'BMCC', term: 'Fall 2026', classNumber: 24560, label: 'MAT 150' },
    members: ['other', 'mei', 'aaliyah'],
    messages: [
      { from: 'aaliyah', text: 'Can someone explain standard deviation like I am five? 😅', minutesAgo: DAY + 3 * HOUR },
      { from: 'mei', text: 'It tells you how spread out the numbers are. Small means they bunch near the average, big means they are all over the place.', minutesAgo: DAY + 2 * HOUR },
      { from: 'aaliyah', text: 'Oh that is so much clearer than the textbook.', minutesAgo: DAY + 2 * HOUR - 5 },
      { from: 'other', text: 'The practice quiz is up now, by the way. Due Friday.', minutesAgo: 7 * HOUR },
      { from: 'mei', text: 'Thanks for the heads up!', minutesAgo: 7 * HOUR - 8 },
    ],
  },
];

export type DemoDirectMessage = { between: [StudentKey, StudentKey]; messages: DemoMessage[] };

/** Direct Messages between Students on the same Home Campus, as the app requires. */
export const DIRECT_MESSAGES: DemoDirectMessage[] = [
  {
    between: ['test', 'priya'],
    messages: [
      { from: 'priya', text: 'Hey! Are you going to the club fair on Thursday?', minutesAgo: 20 * HOUR },
      { from: 'test', text: "Yes! I want to check out the hiking club. You?", minutesAgo: 19 * HOUR },
      { from: 'priya', text: "Same, and the psych club. Let's meet at the front entrance at 12?", minutesAgo: 19 * HOUR - 10 },
      { from: 'test', text: 'Sounds good, see you there 😊', minutesAgo: 18 * HOUR },
    ],
  },
  {
    between: ['test', 'marcus'],
    messages: [
      { from: 'test', text: 'Hi Marcus! I saw you transferred from BMCC. How was the process?', minutesAgo: 6 * HOUR },
      { from: 'marcus', text: 'Pretty smooth! The main thing is to check which credits transfer early. Happy to walk you through it.', minutesAgo: 5 * HOUR },
      { from: 'test', text: 'That would really help, thank you!', minutesAgo: 5 * HOUR - 15 },
    ],
  },
  {
    between: ['other', 'aaliyah'],
    messages: [
      { from: 'aaliyah', text: 'Did you finish the lab from Tuesday?', minutesAgo: 10 * HOUR },
      { from: 'other', text: 'Almost! Stuck on the last part. Want to work on it together after class?', minutesAgo: 9 * HOUR },
      { from: 'aaliyah', text: 'Definitely. Meet in the library at 3?', minutesAgo: 9 * HOUR - 5 },
      { from: 'other', text: 'Perfect 👍', minutesAgo: 9 * HOUR - 8 },
    ],
  },
  {
    between: ['other', 'kevin'],
    messages: [
      { from: 'kevin', text: 'Thanks for sharing your notes last week. They really helped!', minutesAgo: 3 * HOUR },
      { from: 'other', text: "Anytime! Let me know if you want this week's too.", minutesAgo: 2 * HOUR },
    ],
  },
];
