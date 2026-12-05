// What the demo chats say: a few fictional Students, the Sections they share, and the messages in their Section Chats
// and Direct Messages. Plain data, like a Rails fixtures file, so scripts/seed-demo-chats.ts can load it into
// Supabase and Stream and tests/demo-chats.test.ts can check it hangs together. Everyone here is made up.
//
// Issue #11: about 30 Students across both Campuses, and the demo Transfer Student (`camila`) enrolled in Spring 2027
// Hunter Sections. Feed Posts and comments live next door in feed.ts. Add Students and Sections here; the seed script
// picks them up.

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
  /** A stock portrait from randomuser.me, like `women/44`. The seed script uploads it as the profile photo. */
  photo: string;
};

/** A Section by its Campus, Term and class number: the same three things its Section Chat id is made from. */
export type DemoSection = { campus: 'HTR' | 'BMCC'; term: string; classNumber: number; label: string };

/** One message. `minutesAgo` sets its time, so the chat reads as a conversation from the last couple of days. */
export type DemoMessage = { from: StudentKey; text: string; minutesAgo: number };

/** The two Students seed.sql creates, who sign in with password cuny-connect-local. They join the demo chats too. */
const signInStudents = {
  test: { email: 'test.student@stu-mail.hunter.cuny.edu', campus: 'HTR' },
  other: { email: 'other.student@stu-mail.bmcc.cuny.edu', campus: 'BMCC' },
} as const;

/** Demo-only Students. The `demo.` emails make them easy to find, and no codes are ever sent to them. */
const demoStudents = {
  priya: {
    photo: 'women/68',
    email: 'demo.priya.natarajan@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Priya Natarajan',
    major: 'Psychology',
    classYear: 2029,
    bio: 'First year, commuting from Queens. Ask me about the best study spots in the library.',
    studentType: 'freshman',
  },
  marcus: {
    photo: 'men/32',
    email: 'demo.marcus.bell@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Marcus Bell',
    major: 'Computer Science',
    classYear: 2027,
    bio: 'Transferred from BMCC this fall. Happy to talk about the transfer process.',
    studentType: 'transfer',
    transferredFrom: 'BMCC',
  },
  sofia: {
    photo: 'women/44',
    email: 'demo.sofia.alvarez@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Sofia Alvarez',
    major: 'English',
    classYear: 2028,
    bio: 'Writer, coffee enthusiast, and part-time tutor at the Reading/Writing Center.',
    studentType: 'freshman',
  },
  jordan: {
    photo: 'men/86',
    email: 'demo.jordan.kim@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Jordan Kim',
    major: 'Economics',
    classYear: 2028,
    bio: 'Originally from Seoul. Always looking for people to practice English and Korean with.',
    studentType: 'international',
  },
  aaliyah: {
    photo: 'women/79',
    email: 'demo.aaliyah.johnson@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Aaliyah Johnson',
    major: 'Computer Science',
    classYear: 2027,
    bio: 'Planning to transfer to a four-year CS program. Building apps on the weekends.',
    studentType: 'freshman',
  },
  kevin: {
    photo: 'men/75',
    email: 'demo.kevin.osei@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Kevin Osei',
    major: 'Liberal Arts',
    classYear: 2028,
    bio: 'Back in school after ten years working in retail. Night classes and lots of coffee.',
    studentType: 'returning_adult',
  },
  mei: {
    photo: 'women/26',
    email: 'demo.mei.chen@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Mei Chen',
    major: 'Mathematics',
    classYear: 2027,
    bio: 'Math tutor in the learning center. Statistics is my favorite thing to explain.',
    studentType: 'international',
  },
  diego: {
    photo: 'men/46',
    email: 'demo.diego.ramos@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Diego Ramos',
    major: 'Business Administration',
    classYear: 2028,
    bio: 'Dad of a very energetic four-year-old. I do my homework after bedtime.',
    studentType: 'student_parent',
  },
  // More Hunter Students, so Classmates lists and the Feed look busy.
  nadia: {
    photo: 'women/12',
    email: 'demo.nadia.rahman@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Nadia Rahman',
    major: 'Biology',
    classYear: 2029,
    bio: 'Pre-med, lab rat, plant mom. Usually found in the science building.',
    studentType: 'freshman',
  },
  tyler: {
    photo: 'men/14',
    email: 'demo.tyler.brooks@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Tyler Brooks',
    major: 'Film and Media Studies',
    classYear: 2027,
    bio: 'Making short films on a phone and a tripod. Always casting extras.',
    studentType: 'freshman',
  },
  fatima: {
    photo: 'women/90',
    email: 'demo.fatima.diallo@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Fatima Diallo',
    major: 'Nursing',
    classYear: 2028,
    bio: 'From Dakar, now in Harlem. I speak French, Wolof and a little Spanish.',
    studentType: 'international',
  },
  sam: {
    photo: 'men/62',
    email: 'demo.sam.goldberg@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Sam Goldberg',
    major: 'History',
    classYear: 2027,
    bio: 'Finishing the degree I started in 2009. Ask me about the Lower East Side.',
    studentType: 'returning_adult',
  },
  luis: {
    photo: 'men/22',
    email: 'demo.luis.ortega@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Luis Ortega',
    major: 'Mathematics',
    classYear: 2028,
    bio: 'Proofs, chess and Bronx bodega sandwiches.',
    studentType: 'freshman',
  },
  hannah: {
    photo: 'women/33',
    email: 'demo.hannah.park@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Hannah Park',
    major: 'Computer Science',
    classYear: 2028,
    bio: 'Women in CS club, hackathons, and too many browser tabs.',
    studentType: 'freshman',
  },
  olivia: {
    photo: 'women/57',
    email: 'demo.olivia.brown@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Olivia Brown',
    major: 'Public Health',
    classYear: 2027,
    bio: 'Mom of twins. If I reply at 5am, that is my study time.',
    studentType: 'student_parent',
  },
  ethan: {
    photo: 'men/5',
    email: 'demo.ethan.wright@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Ethan Wright',
    major: 'Economics',
    classYear: 2029,
    bio: 'First semester, first time living in the city. Recommendations welcome.',
    studentType: 'freshman',
  },
  amara: {
    photo: 'women/63',
    email: 'demo.amara.okafor@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Amara Okafor',
    major: 'Political Science',
    classYear: 2027,
    bio: 'BMCC alum, now at Hunter. Student government and debate team.',
    studentType: 'transfer',
    transferredFrom: 'BMCC',
  },
  rafael: {
    photo: 'men/36',
    email: 'demo.rafael.santos@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Rafael Santos',
    major: 'Computer Science',
    classYear: 2028,
    bio: 'Transferring from BMCC in the spring. Already scoping out the CS lounge.',
    studentType: 'transfer',
    transferredFrom: 'BMCC',
  },
  // The demo Transfer Student the presenter signs in as: moving from BMCC to Hunter for Spring 2027.
  camila: {
    photo: 'women/21',
    email: 'demo.camila.reyes@stu-mail.hunter.cuny.edu',
    campus: 'HTR',
    name: 'Camila Reyes',
    major: 'Computer Science',
    classYear: 2028,
    bio: 'Finished my associate degree at BMCC and starting at Hunter this spring. Looking for study buddies!',
    studentType: 'transfer',
    transferredFrom: 'BMCC',
  },
  // More BMCC Students.
  jasmine: {
    photo: 'women/9',
    email: 'demo.jasmine.lee@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Jasmine Lee',
    major: 'Nursing',
    classYear: 2027,
    bio: 'Future ER nurse. Anatomy flashcards on every subway ride.',
    studentType: 'freshman',
  },
  andre: {
    photo: 'men/52',
    email: 'demo.andre.williams@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Andre Williams',
    major: 'Criminal Justice',
    classYear: 2028,
    bio: 'Brooklyn born. Basketball after class, law school someday.',
    studentType: 'freshman',
  },
  grace: {
    photo: 'women/48',
    email: 'demo.grace.mensah@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Grace Mensah',
    major: 'Accounting',
    classYear: 2027,
    bio: 'From Accra. Numbers make sense to me; NYC winters do not.',
    studentType: 'international',
  },
  tuan: {
    photo: 'men/41',
    email: 'demo.tuan.nguyen@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Tuan Nguyen',
    major: 'Computer Science',
    classYear: 2028,
    bio: 'Learning Python, building Discord bots, eating pho.',
    studentType: 'freshman',
  },
  maria: {
    photo: 'women/37',
    email: 'demo.maria.gonzalez@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'María González',
    major: 'Early Childhood Education',
    classYear: 2027,
    bio: 'Two kids, one degree in progress. Hablo español también.',
    studentType: 'student_parent',
  },
  daniel: {
    photo: 'men/18',
    email: 'demo.daniel.cohen@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Daniel Cohen',
    major: 'Video Arts and Technology',
    classYear: 2028,
    bio: 'Editing everything. Looking for people to film with.',
    studentType: 'freshman',
  },
  zara: {
    photo: 'women/15',
    email: 'demo.zara.ahmed@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Zara Ahmed',
    major: 'Health Information Technology',
    classYear: 2027,
    bio: 'Spreadsheets and hospital records. Weirdly into both.',
    studentType: 'freshman',
  },
  robert: {
    photo: 'men/67',
    email: 'demo.robert.jackson@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Robert Jackson',
    major: 'Business Administration',
    classYear: 2027,
    bio: 'Army veteran back in school. Planning to open a small business.',
    studentType: 'returning_adult',
  },
  lena: {
    photo: 'women/71',
    email: 'demo.lena.petrova@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Lena Petrova',
    major: 'Mathematics',
    classYear: 2028,
    bio: 'From Sofia, Bulgaria. Calculus tutor and amateur baker.',
    studentType: 'international',
  },
  chris: {
    photo: 'men/28',
    email: 'demo.chris.taylor@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Chris Taylor',
    major: 'Engineering Science',
    classYear: 2028,
    bio: 'Robotics club. Will fix your bike for a coffee.',
    studentType: 'freshman',
  },
  yasmin: {
    photo: 'women/82',
    email: 'demo.yasmin.haddad@stu-mail.bmcc.cuny.edu',
    campus: 'BMCC',
    name: 'Yasmin Haddad',
    major: 'Liberal Arts',
    classYear: 2027,
    bio: 'Poetry open mics on Thursdays. Hoping to transfer to Hunter for English.',
    studentType: 'freshman',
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
    members: ['test', 'priya', 'sofia', 'jordan', 'marcus', 'nadia', 'ethan', 'fatima', 'olivia'],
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
    members: ['test', 'marcus', 'jordan', 'priya', 'hannah', 'luis', 'tyler'],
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
    members: ['test', 'sofia', 'priya', 'sam', 'amara'],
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
    members: ['other', 'aaliyah', 'mei', 'diego', 'kevin', 'tuan', 'chris', 'daniel'],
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
    members: ['other', 'kevin', 'diego', 'aaliyah', 'yasmin', 'robert', 'jasmine'],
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
    members: ['other', 'mei', 'aaliyah', 'lena', 'grace', 'zara', 'andre', 'maria'],
    messages: [
      { from: 'aaliyah', text: 'Can someone explain standard deviation like I am five? 😅', minutesAgo: DAY + 3 * HOUR },
      { from: 'mei', text: 'It tells you how spread out the numbers are. Small means they bunch near the average, big means they are all over the place.', minutesAgo: DAY + 2 * HOUR },
      { from: 'aaliyah', text: 'Oh that is so much clearer than the textbook.', minutesAgo: DAY + 2 * HOUR - 5 },
      { from: 'other', text: 'The practice quiz is up now, by the way. Due Friday.', minutesAgo: 7 * HOUR },
      { from: 'mei', text: 'Thanks for the heads up!', minutesAgo: 7 * HOUR - 8 },
    ],
  },
  // Spring 2027 at Hunter: the demo Transfer Student's next-semester Sections, with future Classmates already there.
  {
    section: { campus: 'HTR', term: 'Spring 2027', classNumber: 2694, label: 'CSCI 13500' },
    members: ['camila', 'rafael', 'hannah', 'marcus', 'luis'],
    messages: [
      { from: 'rafael', text: 'Who else is taking 135 with Maryash in the spring? 👋', minutesAgo: DAY + 9 * HOUR },
      { from: 'hannah', text: 'Me! Heard the projects are tough but you learn a ton of C++.', minutesAgo: DAY + 8 * HOUR },
      { from: 'marcus', text: 'Took 127 this fall. Start the labs early and use the tutoring center, seriously.', minutesAgo: DAY + 7 * HOUR },
      { from: 'luis', text: 'Anyone want to set up a study group before the term starts?', minutesAgo: 10 * HOUR },
      { from: 'rafael', text: "Count me in. I'm coming from BMCC so this is all new.", minutesAgo: 9 * HOUR },
    ],
  },
  {
    section: { campus: 'HTR', term: 'Spring 2027', classNumber: 3251, label: 'CSCI 15000' },
    members: ['camila', 'hannah', 'luis', 'jordan'],
    messages: [
      { from: 'luis', text: 'Discrete structures in the spring, anyone? I can share my proofs notes from MATH 125.', minutesAgo: 20 * HOUR },
      { from: 'hannah', text: 'Yes please! Proofs scare me a little.', minutesAgo: 19 * HOUR },
      { from: 'jordan', text: "Let's do a winter break warm-up session in January.", minutesAgo: 6 * HOUR },
    ],
  },
  {
    section: { campus: 'HTR', term: 'Spring 2027', classNumber: 1572, label: 'PSYCH 15000' },
    members: ['camila', 'priya', 'nadia', 'olivia', 'amara'],
    messages: [
      { from: 'priya', text: 'Human Development next semester! Anyone have the textbook from a previous term?', minutesAgo: DAY + 2 * HOUR },
      { from: 'olivia', text: 'I can lend mine. Watching my twins grow up counts as extra credit, right? 😂', minutesAgo: DAY + HOUR },
      { from: 'amara', text: 'Ha! I heard Professor Schnieder is great. Excited for this one.', minutesAgo: 4 * HOUR },
    ],
  },
  {
    section: { campus: 'HTR', term: 'Spring 2027', classNumber: 2976, label: 'ENGL 22000' },
    members: ['camila', 'sofia', 'sam'],
    messages: [
      { from: 'sofia', text: 'Anyone else in 220 this spring? I tutor at the Writing Center if you need help with essays.', minutesAgo: 15 * HOUR },
      { from: 'sam', text: 'I am! First English class in about fifteen years, so I will take you up on that.', minutesAgo: 14 * HOUR },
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
  {
    between: ['camila', 'marcus'],
    messages: [
      { from: 'camila', text: 'Hi Marcus! I saw you also came from BMCC. I start at Hunter in the spring.', minutesAgo: 30 * HOUR },
      { from: 'marcus', text: 'Welcome! Check your transfer credits on CUNYfirst early, and join the CS Discord.', minutesAgo: 29 * HOUR },
      { from: 'camila', text: 'Thank you! Are you taking 135 too? I see you in the class chat.', minutesAgo: 28 * HOUR },
      { from: 'marcus', text: "Yep. Let's be lab partners 🤝", minutesAgo: 27 * HOUR },
    ],
  },
];
