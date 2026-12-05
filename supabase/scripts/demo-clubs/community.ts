// Demo content for two Club Chats: Computer Programming Club (60 Members, Umarbin is Vice President) and Myanmar
// Student Association (30 Members, Umarbin is a regular Member), so the app can be shown from an Officer's and a
// Member's point of view. Everyone here except the team is fictional; photos are randomuser.me portraits.
import { EXTRA_STUDENTS, OWNER } from '../demo-sections/content.ts';

export type NewStudent = {
  email: string;
  name: string;
  major: string;
  classYear: number;
  photo: string;
  /** A real photo in demo-clubs/officer-photos/ (from Umarbin), used instead of the randomuser.me portrait. */
  photoFile?: string;
};

const bmcc = (name: string) => `demo.${name.toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/ +/g, '.')}@stu-mail.bmcc.cuny.edu`;
const student = (name: string, photo: string, major: string, classYear = 2027): NewStudent => ({
  email: bmcc(name),
  name,
  photo,
  major,
  classYear,
});

const mykael = 'demo.mykael.sicard@stu-mail.bmcc.cuny.edu';
const azim = 'demo.azim.siddiki@stu-mail.bmcc.cuny.edu';

// ---- Computer Programming Club --------------------------------------------------------------------------------

const giovanna = { ...student('Giovanna Rodriguez', 'women/52', 'Computer Science', 2026), photoFile: 'giovanna-rodriguez-left.jpg' };
const jack = { ...student('Jack Flores', 'men/53', 'Computer Information Systems'), photoFile: 'jack-flores.jpg' };
const songzhu = { ...student('Songzhu Ma', 'women/54', 'Computer Science'), photoFile: 'songzhu-ma.jpg' };

const programmers = (
  [
    ['Devin Okafor', 'men/55'], ['Sofia Mendez', 'women/56'], ['Arjun Nair', 'men/57'], ['Grace Liu', 'women/58'],
    ['Tomas Rivera', 'men/59'], ['Zainab Hussain', 'women/60'], ['Kenji Watanabe', 'men/61'], ['Maya Goldberg', 'women/62'],
    ['Andre Baptiste', 'men/63'], ['Fatima Diallo', 'women/64'], ['Luis Castillo', 'men/65'], ['Emily Chen', 'women/66'],
    ['Noah Williams', 'men/67'], ['Yasmin Saleh', 'women/68'], ['Daniel Park', 'men/69'], ['Ariana Torres', 'women/70'],
    ['Kwame Mensah', 'men/71'], ['Lily Nguyen', 'women/72'],
  ] as const
).map(([name, photo], index) =>
  student(name, photo, ['Computer Science', 'Computer Information Systems', 'Engineering Science', 'Mathematics'][index % 4]),
);

export const PROGRAMMING = {
  nameFragment: 'computer programming',
  logo: 'computer-programming-club.jpg',
  officers: [
    { email: giovanna.email, title: 'President' },
    { email: OWNER, title: 'Vice President' },
    { email: jack.email, title: 'Secretary' },
    { email: songzhu.email, title: 'Treasurer' },
  ],
  // 60 in all: the 4 Officers, the rest of the team, 18 new Students and all 36 extra Students from the Sections seed.
  members: [mykael, azim, ...programmers.map((s) => s.email), ...EXTRA_STUDENTS.map((s) => s.email)],
  newStudents: [giovanna, jack, songzhu, ...programmers],
};

const G = giovanna.email;
const J = jack.email;
const S = songzhu.email;
const U = OWNER;
const p = (i: number) => programmers[i].email;
const x = (i: number) => EXTRA_STUDENTS[i].email;

export const PROGRAMMING_MESSAGES: [string, string][] = [
  [G, 'Welcome to the Computer Programming Club chat everyone! 👋 This is where all club updates will go from now on, no more hunting through Discord/WhatsApp.'],
  [U, 'Hey all, I’m Umarbin, VP this semester. If you’re new, drop your name + what you’re learning right now!'],
  [p(0), 'Devin here, learning Python for CSC 111. Trying to get into web dev'],
  [p(1), 'Sofia! Just finished my first JavaScript project, a to-do app lol'],
  [x(0), 'Renata, CS major, learning C++ and suffering through pointers 😭'],
  [U, 'Pointers are a rite of passage 😂 we can do a session on them'],
  [p(2), 'Arjun, I do mostly Java. Interested in the hackathon stuff'],
  [p(3), 'Grace here, data science + SQL. Is there a club GitHub org?'],
  [J, 'Yes! I’ll post the invite link after the meeting. Send me your GitHub usernames'],
  [x(1), 'Marcus, totally new to coding. Is it ok if I don’t know anything yet?'],
  [G, 'Absolutely, that’s literally what the club is for. Half of us started from zero'],
  [p(4), 'Can confirm, I couldn’t write a for loop last year'],
  [S, 'Reminder: club dues are optional this semester. The budget for pizza nights is covered by student activities 🍕'],
  [p(5), 'W treasurer'],
  [x(4), 'When is the next meeting?'],
  [U, 'Thursday 2pm in N-451. I’ll tag it as an announcement so it stays pinned in the details'],
  [p(6), 'Is anyone doing LeetCode? I want a study buddy for interview prep'],
  [x(9), 'Me! I’m trying to do one a day'],
  [p(7), 'Same, let’s make a LeetCode thread'],
  [p(8), 'Does anyone know if the CS tutoring center is open on Saturdays?'],
  [x(13), 'It’s open 10 to 2 on Saturdays, room S-500'],
  [J, 'Meeting notes from today: 1) Git workshop next week 2) Hack Night in two weeks 3) we need volunteers for the club fair table'],
  [p(9), 'I can help at the club fair table!'],
  [x(17), 'Me too, which day?'],
  [J, 'Wednesday 12-2. I’ll make a sign up sheet'],
  [p(10), 'For the Git workshop do we need to install anything beforehand?'],
  [U, 'Just install Git and make a GitHub account. We’ll do the rest together. Bring your laptop!'],
  [p(11), 'What if I only have a Chromebook?'],
  [U, 'Chromebook works, we’ll use GitHub Codespaces in the browser'],
  [x(22), 'Shoutout to whoever made the Python cheat sheet last week, it saved me on my quiz'],
  [G, 'That was Songzhu 🙌'],
  [S, 'Glad it helped! I’ll make one for Java next'],
  [p(12), 'Can we do a session on building a resume/portfolio site?'],
  [G, 'Love that idea. Adding it to the list for after Hack Night'],
  [p(13), 'Anyone want to team up for Hack Night? I’m good at design, need someone for backend'],
  [p(2), 'I can do backend (Java/Spring or Node). DM me'],
  [x(26), 'Is Hack Night only for CS majors?'],
  [U, 'Nope, open to every BMCC student. Bring friends!'],
  [p(14), 'Are there prizes?'],
  [S, 'Top 3 teams get prizes, and everyone gets stickers + pizza'],
  [p(15), 'I made a Discord bot for the club, should I share the code?'],
  [J, 'Yes please! Post the repo link here'],
  [p(16), 'This chat is so much easier than having 3 different group chats lol'],
  [x(30), 'Fr, I never checked the Discord'],
  [U, 'That’s the whole point 😄 see everyone Thursday!'],
];

export const PROGRAMMING_ANNOUNCEMENTS = [12, 15, 21, 39]; // indexes into PROGRAMMING_MESSAGES that Officers tagged

// ---- Myanmar Student Association --------------------------------------------------------------------------------

const msaOfficers = [
  student('Thant Zin Aung', 'men/75', 'Business Administration', 2026),
  student('Hnin Wai Phyo', 'women/76', 'Nursing'),
  student('Kyaw Min Htet', 'men/77', 'Accounting'),
  student('Su Myat Noe', 'women/78', 'Computer Information Systems'),
];
const msaMembers = (
  [
    ['Aung Ko Ko', 'men/79'], ['May Thu Kyaw', 'women/80'], ['Zaw Lin Htut', 'men/81'], ['Ei Mon Kyaw', 'women/82'],
    ['Min Khant Paing', 'men/83'], ['Thiri Win', 'women/84'], ['Htet Aung Lin', 'men/85'], ['Nandar Hlaing', 'women/86'],
    ['Pyae Phyo Kyaw', 'men/87'], ['Khin Myo Thant', 'women/88'], ['Ye Yint Aung', 'men/89'], ['Shwe Sin Oo', 'women/90'],
    ['Nay Lin Tun', 'men/91'], ['Thazin Moe', 'women/92'], ['Hein Htet Zaw', 'men/93'], ['Yamin Aye', 'women/94'],
    ['Sai Kham Leng', 'men/95'], ['Wai Yan Phyo', 'women/96'], ['Kaung Myat Thu', 'men/97'], ['Phyu Sin Thant', 'women/98'],
    ['Lin Lat Htoo', 'men/40'], ['Moe Pwint Phyu', 'women/41'], ['Tun Tun Naing', 'men/42'], ['Chit Su Wai', 'women/43'],
    ['Myo Zaw Oo', 'men/44'],
  ] as const
).map(([name, photo], index) =>
  student(name, photo, ['Liberal Arts', 'Nursing', 'Business Administration', 'Computer Science', 'Accounting'][index % 5]),
);

export const MYANMAR = {
  nameFragment: 'myanmar',
  logo: 'myanmar-student-association.jpg',
  officers: [
    { email: msaOfficers[0].email, title: 'President' },
    { email: msaOfficers[1].email, title: 'Vice President' },
    { email: msaOfficers[2].email, title: 'Secretary' },
    { email: msaOfficers[3].email, title: 'Treasurer' },
  ],
  // 30 in all: the 4 Officers, Umarbin (a regular Member here) and 25 Members.
  members: [OWNER, ...msaMembers.map((s) => s.email)],
  newStudents: [...msaOfficers, ...msaMembers],
};

const T = msaOfficers[0].email;
const H = msaOfficers[1].email;
const K = msaOfficers[2].email;
const N = msaOfficers[3].email;
const m = (i: number) => msaMembers[i].email;

export const MYANMAR_MESSAGES: [string, string][] = [
  [T, 'Mingalaba everyone! 🇲🇲 Welcome to the Myanmar Student Association chat. All our updates will be here now'],
  [H, 'So happy to see so many of us at BMCC! Please introduce yourselves'],
  [m(0), 'Mingalaba! Aung Ko Ko, first semester, Liberal Arts'],
  [m(1), 'May Thu here, Nursing 💉 nice to meet everyone'],
  [U, 'Hi everyone, Umarbin here! CS major, excited to be part of this'],
  [m(2), 'Zaw Lin, I just moved to NY from Yangon in August'],
  [H, 'Welcome Zaw Lin!! If you need help with anything (MetroCard, CUNYfirst, anything) just ask here'],
  [m(3), 'Is anyone else from Mandalay? 😄'],
  [m(5), 'Me!! Which part?'],
  [K, 'Meeting recap: we’re planning a Thingyan-style cultural night in the spring and a food sale this month'],
  [m(4), 'Food sale!! I can bring mohinga'],
  [m(7), 'My mom makes the best shan noodles, I’ll ask her'],
  [N, 'For the food sale, all money goes to the club fund for the cultural night. I’ll keep a sign up list for who brings what'],
  [m(8), 'I can bring lahpet thoke (tea leaf salad)'],
  [m(9), 'Samosa thoke here 🙋‍♀️'],
  [T, 'This is going to be amazing. Food sale is next Wednesday 11-3 in the main lobby'],
  [m(6), 'Does anyone know a good place to buy Burmese groceries near campus?'],
  [m(10), 'There’s a shop in Queens on Roosevelt Ave, worth the trip'],
  [m(11), 'Also check the Burmese market in Elmhurst on weekends'],
  [H, 'We’re also starting a Burmese language corner for people who grew up here and want to practice reading/writing'],
  [m(12), 'Yes please! I can speak but I can’t read at all 😅'],
  [m(13), 'Same here'],
  [U, 'Count me in too'],
  [K, 'Language corner will be every other Friday 1pm, room N-305'],
  [m(14), 'Can friends who aren’t Burmese come to the cultural night?'],
  [T, 'Of course! Everyone is welcome, bring your friends'],
  [m(15), 'Who’s doing the traditional dance performance? I used to do it back home'],
  [H, 'Yamin, please join the performance team!! DM me'],
  [m(16), 'Reminder to fill out the club interest survey if you haven’t yet'],
  [N, 'We raised $340 at the last bake sale, thank you everyone 🙏'],
  [m(17), 'Amazing!!'],
  [m(18), 'Proud of this club fr'],
  [T, 'See everyone at the food sale! Wear something with our club colors if you can 💛💚❤️'],
];

export const MYANMAR_ANNOUNCEMENTS = [9, 15, 23, 29];
