// The demo events for the Events tab: plain data, like a Rails fixtures file, loaded by scripts/seed-demo-events.ts.
// Everything here is made up. Posters are in ./posters, named by `poster`.
//
// People are named by email: the demo Students from ../demo-chats/content.ts, the two seed.sql Students, and the team's
// hosted demo accounts. Anyone the target database doesn't have (such as the team accounts on a local stack) is skipped,
// so the same file works locally and on hosted.

import { DEMO_STUDENTS, SIGN_IN_STUDENTS } from '../demo-chats/content.ts';

const d = DEMO_STUDENTS;
const TEAM = {
  umarbin: 'demo.umarbin.siddiki@stu-mail.bmcc.cuny.edu',
  mykael: 'demo.mykael.sicard@stu-mail.bmcc.cuny.edu',
  azim: 'demo.azim.siddiki@stu-mail.bmcc.cuny.edu',
};
const other = SIGN_IN_STUDENTS.other.email;
const test = SIGN_IN_STUDENTS.test.email;

export type DemoEvent = {
  /** Stable id, so re-running the seed updates the event instead of adding another. */
  id: string;
  campus: 'HTR' | 'BMCC';
  title: string;
  hostLabel: string | null;
  location: string;
  /** Street address for the Directions button. */
  address: string;
  /** 'cuny' shows the event on every Campus and in Trending CUNY-wide. */
  scope: 'campus' | 'cuny';
  description: string;
  /** Days from the day the seed runs, and the start time in New York, as hours after midnight. */
  inDays: number;
  atHour: number;
  hours: number;
  poster: string;
  /** The Student who hosts it. Must be on `campus`. Falls back to the next email if the first is missing. */
  hosts: string[];
  going: string[];
  interested: string[];
  /** [inviter, invitee] pairs. Only created when the two really are Classmates, as the app requires. */
  invites: [string, string][];
};

export const DEMO_EVENTS: DemoEvent[] = [
  {
    id: 'e0000000-0000-4000-8000-000000000001',
    campus: 'BMCC',
    title: 'Hack Night: Build Anything',
    scope: 'cuny',
    hostLabel: 'BMCC Coding Club',
    location: 'Fiterman Hall, room 1001',
    address: '245 Greenwich St, New York, NY 10007',
    description:
      'Bring a laptop and an idea (or borrow one of ours). Mentors from the CS department will be around to help you get unstuck. Snacks all night.',
    inDays: 1,
    atHour: 18,
    hours: 5,
    poster: 'hack-night',
    hosts: [d.aaliyah.email],
    going: [TEAM.mykael, TEAM.azim, d.kevin.email, d.mei.email, d.diego.email, d.tuan.email, d.chris.email, other],
    interested: [d.daniel.email, d.jasmine.email, d.zara.email],
    invites: [
      [TEAM.mykael, TEAM.umarbin],
      [d.aaliyah.email, other],
    ],
  },
  {
    id: 'e0000000-0000-4000-8000-000000000002',
    campus: 'BMCC',
    title: 'Panthers vs. Hostos: Pack the Gym',
    scope: 'campus',
    hostLabel: 'BMCC Athletics',
    location: 'BMCC Gym, 199 Chambers St',
    address: '199 Chambers St, New York, NY 10007',
    description: 'Wear blue and orange. First 100 students get a free Panthers scarf.',
    inDays: 2,
    atHour: 19,
    hours: 2,
    poster: 'basketball',
    hosts: [d.andre.email],
    going: [TEAM.azim, d.andre.email, d.robert.email, d.daniel.email, d.kevin.email, d.grace.email, d.yasmin.email],
    interested: [TEAM.mykael, d.diego.email, d.chris.email, d.maria.email],
    invites: [[TEAM.azim, TEAM.umarbin]],
  },
  {
    id: 'e0000000-0000-4000-8000-000000000003',
    campus: 'BMCC',
    title: 'Open Mic: Poetry, Bars & Songs',
    scope: 'campus',
    hostLabel: 'BMCC Poetry Society',
    location: 'Theatre 2, 199 Chambers St',
    address: '199 Chambers St, New York, NY 10007',
    description: 'Five minutes on the mic for anyone who signs up at the door. First timers especially welcome.',
    inDays: 4,
    atHour: 18.5,
    hours: 2.5,
    poster: 'open-mic',
    hosts: [d.yasmin.email],
    going: [d.yasmin.email, d.lena.email, d.zara.email, d.jasmine.email, other],
    interested: [TEAM.mykael, d.grace.email, d.mei.email],
    invites: [[d.mei.email, other]],
  },
  {
    id: 'e0000000-0000-4000-8000-000000000004',
    campus: 'BMCC',
    title: 'Finals Study Jam + Free Pizza',
    scope: 'campus',
    hostLabel: 'BMCC Learning Resource Center',
    location: 'A. Philip Randolph Library, 2nd floor',
    address: '199 Chambers St, New York, NY 10007',
    description: 'Quiet tables, tutors for math and English, and pizza at 6. Bring your study group or find one here.',
    inDays: 5,
    atHour: 16,
    hours: 4,
    poster: 'study-jam',
    hosts: [d.mei.email],
    going: [TEAM.mykael, d.mei.email, d.aaliyah.email, d.lena.email, d.grace.email, d.kevin.email],
    interested: [TEAM.azim, d.tuan.email, d.robert.email, other],
    invites: [],
  },
  {
    id: 'e0000000-0000-4000-8000-000000000005',
    campus: 'BMCC',
    title: 'Holiday Thrift Swap',
    scope: 'campus',
    hostLabel: 'BMCC Student Life',
    location: 'Main lobby, 199 Chambers St',
    address: '199 Chambers St, New York, NY 10007',
    description: 'Bring three things you don’t wear anymore, take three things home. Leftovers go to a local shelter.',
    inDays: 6,
    atHour: 12,
    hours: 3,
    poster: 'thrift-swap',
    hosts: [d.grace.email],
    going: [d.grace.email, d.maria.email, d.zara.email],
    interested: [TEAM.azim, d.jasmine.email, d.lena.email, d.yasmin.email],
    invites: [],
  },
  {
    id: 'e0000000-0000-4000-8000-000000000006',
    campus: 'BMCC',
    title: 'Next Stop: Senior College Transfer Night',
    scope: 'cuny',
    hostLabel: 'Transfer Resource Center',
    location: 'Murray Hall, room 1101',
    address: '199 Chambers St, New York, NY 10007',
    description: 'Alumni who transferred to Hunter, Baruch and City College answer your questions about credits and applications.',
    inDays: 8,
    atHour: 17,
    hours: 2,
    poster: 'transfer-night',
    hosts: [d.daniel.email],
    going: [d.daniel.email, d.diego.email],
    interested: [TEAM.umarbin, d.kevin.email, d.chris.email],
    invites: [],
  },
  {
    id: 'e0000000-0000-4000-8000-000000000007',
    campus: 'BMCC',
    title: 'CUNY Connect Launch Party',
    scope: 'cuny',
    hostLabel: 'CUNY Connect team',
    location: 'Richard Harris Terrace',
    address: '199 Chambers St, New York, NY 10007',
    description: 'Demo day afterparty. Come celebrate, and bring a friend from any of your classes.',
    inDays: 1,
    atHour: 17,
    hours: 3,
    poster: 'launch-party',
    // Umarbin hosts it on hosted, so the demo shows Hosting; locally a BMCC demo Student does.
    hosts: [TEAM.umarbin, d.kevin.email],
    going: [TEAM.umarbin, TEAM.mykael, TEAM.azim, d.kevin.email, d.aaliyah.email],
    interested: [d.mei.email, d.tuan.email],
    invites: [],
  },
  {
    id: 'e0000000-0000-4000-8000-000000000008',
    campus: 'HTR',
    title: 'Hunter Winter Formal',
    scope: 'cuny',
    hostLabel: 'Hunter Student Government',
    location: 'Hunter West Lobby',
    address: '695 Park Ave, New York, NY 10065',
    description: 'Dress up, DJ until midnight, photo booth and dessert table.',
    inDays: 7,
    atHour: 20,
    hours: 4,
    poster: 'winter-formal',
    hosts: [d.sofia.email],
    going: [
      d.sofia.email,
      d.priya.email,
      d.marcus.email,
      d.jordan.email,
      d.nadia.email,
      d.tyler.email,
      d.hannah.email,
      d.olivia.email,
      d.ethan.email,
      test,
    ],
    interested: [d.fatima.email, d.sam.email, d.luis.email, d.amara.email, d.rafael.email],
    invites: [[d.priya.email, test]],
  },
  {
    id: 'e0000000-0000-4000-8000-000000000009',
    campus: 'HTR',
    title: 'Coffee & Careers in Psychology',
    scope: 'campus',
    hostLabel: 'Hunter Psych Club',
    location: 'Thomas Hunter Hall, room 512',
    address: '930 Lexington Ave, New York, NY 10065',
    description: 'Psych grads working in research, counseling and UX talk about how they got there. Free coffee.',
    inDays: 3,
    atHour: 13,
    hours: 1.5,
    poster: 'coffee-careers',
    hosts: [d.priya.email],
    going: [d.priya.email, d.fatima.email, d.amara.email],
    interested: [d.sofia.email, d.hannah.email, test],
    invites: [],
  },
];
