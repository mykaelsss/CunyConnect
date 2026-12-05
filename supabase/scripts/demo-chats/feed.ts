// What the demo Campus Feeds say: Posts, comments and likes from the Students in content.ts, spread over the last
// couple of days. Plain data like content.ts; scripts/seed-demo-chats.ts loads it and tests/demo-chats.test.ts
// checks it. Each Post and comment has a fixed id, so re-running the seed skips the ones already there.
import type { StudentKey } from './content.ts';

const HOUR = 60;
const DAY = 24 * HOUR;

export type DemoComment = {
  from: StudentKey;
  text: string;
  minutesAgo: number;
  /** Replies to this comment, at any depth (#96). */
  replies?: DemoComment[];
  /** Students who liked this comment (#96). */
  likedBy?: StudentKey[];
  /** Deleted after seeding, so it shows as "Comment deleted" above its replies (#96). */
  deleted?: boolean;
};

export type DemoPost = {
  /** Fixed id, so the seed is idempotent, like find_or_create_by on a primary key. */
  id: string;
  from: StudentKey;
  text: string;
  minutesAgo: number;
  likedBy: StudentKey[];
  comments: DemoComment[];
};

/** `c0000000-…-000000000NNN` for Post n, `d0…` for its comments: easy to spot, never clashes with seeds/campus-feed.sql. */
const postId = (n: number) => `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const commentId = (post: number, n: number) =>
  `d0000000-0000-4000-8000-${String(post * 100 + n).padStart(12, '0')}`;
/** `e0…` for replies: the k-th reply on Post n, counting depth-first through its threads. */
export const replyId = (post: number, k: number) => `e0000000-0000-4000-8000-${String(post * 1000 + k).padStart(12, '0')}`;

/**
 * Posts on both Campus Feeds. A Post goes on its author's Home Campus Feed, as the app requires. Add new Posts at the
 * end: a comment's id comes from its Post's place in this list, so moving a Post would clash with seeded comments.
 */
export const POSTS: DemoPost[] = [
  // Hunter
  {
    id: postId(1),
    from: 'nadia',
    text: 'The cherry tomatoes in the 6th floor greenhouse are finally ripe 🍅 Bio club is giving them away after 3pm.',
    minutesAgo: 2 * DAY - 30,
    likedBy: ['priya', 'fatima', 'olivia', 'ethan', 'test'],
    comments: [
      { from: 'ethan', text: 'Wait, Hunter has a greenhouse??', minutesAgo: 2 * DAY - 45 },
      { from: 'nadia', text: 'Top of the North building! Come by, it is the best kept secret on campus.', minutesAgo: 2 * DAY - 60 },
    ],
  },
  {
    id: postId(2),
    from: 'sam',
    text: 'Back in a classroom for the first time since 2009. The coffee is better, the chairs are not. Glad to be here.',
    minutesAgo: 2 * DAY - 3 * HOUR,
    likedBy: ['olivia', 'sofia', 'amara', 'marcus', 'priya', 'luis'],
    comments: [
      { from: 'olivia', text: 'Welcome back! Returning students unite 🙌', minutesAgo: 2 * DAY - 3 * HOUR - 20 },
      { from: 'sofia', text: 'Love this. Come by the Writing Center anytime.', minutesAgo: 2 * DAY - 4 * HOUR },
    ],
  },
  {
    id: postId(3),
    from: 'hannah',
    text: 'Women in CS is hosting a resume workshop Thursday at 1pm in the CS lounge. Pizza included, all majors welcome!',
    minutesAgo: DAY + 10 * HOUR,
    likedBy: ['priya', 'jordan', 'marcus', 'luis', 'rafael', 'test'],
    comments: [
      {
        from: 'marcus',
        text: 'Will there be anyone from the internship office?',
        minutesAgo: DAY + 9 * HOUR,
        likedBy: ['priya', 'jordan', 'luis'],
        deleted: true,
        replies: [
          {
            from: 'hannah',
            text: 'Yes! Two recruiters from the internship office, plus a career counselor doing quick resume reviews.',
            minutesAgo: DAY + 8 * HOUR + 50,
            likedBy: ['priya', 'luis', 'jordan', 'test'],
            replies: [
              { from: 'priya', text: 'Do we need to bring printed copies?', minutesAgo: DAY + 8 * HOUR + 40 },
              { from: 'luis', text: 'Saving my seat now 🍕', minutesAgo: DAY + 8 * HOUR + 35 },
            ],
          },
        ],
      },
      { from: 'hannah', text: 'Yes, two recruiters and a career counselor!', minutesAgo: DAY + 8 * HOUR + 30 },
      { from: 'rafael', text: 'I am not at Hunter until spring but can I still come? 👀', minutesAgo: DAY + 8 * HOUR, likedBy: ['hannah'] },
    ],
  },
  {
    id: postId(4),
    from: 'fatima',
    text: 'Looking for a French conversation partner! I can help with French if you help me with my nursing pharmacology flashcards 😅',
    minutesAgo: DAY + 6 * HOUR,
    likedBy: ['jordan', 'nadia', 'sofia'],
    comments: [
      { from: 'jordan', text: 'I took French in high school and forgot all of it. Count me in.', minutesAgo: DAY + 5 * HOUR },
    ],
  },
  {
    id: postId(5),
    from: 'tyler',
    text: 'Shooting a short film in Central Park on Saturday morning. Need 4 extras to walk dogs (dogs provided). DM me!',
    minutesAgo: DAY + 2 * HOUR,
    likedBy: ['ethan', 'priya', 'luis', 'amara', 'hannah', 'sofia', 'test'],
    comments: [
      { from: 'ethan', text: 'The dogs provided part sold me.', minutesAgo: DAY + HOUR + 30 },
      { from: 'priya', text: 'Can I bring a friend?', minutesAgo: DAY + HOUR },
      { from: 'tyler', text: 'The more the merrier! Meet at the Columbus Circle entrance at 9.', minutesAgo: DAY + 40 },
    ],
  },
  {
    id: postId(6),
    from: 'olivia',
    text: 'PSA for student parents: the Hunter Child Care Center still has a few spring spots open. Applications close Friday.',
    minutesAgo: 20 * HOUR,
    likedBy: ['sam', 'amara', 'fatima', 'nadia'],
    comments: [{ from: 'amara', text: 'Sharing this with student government, thank you!', minutesAgo: 19 * HOUR }],
  },
  {
    id: postId(7),
    from: 'ethan',
    text: 'Best cheap lunch within 5 minutes of 68th St? Go.',
    minutesAgo: 14 * HOUR,
    likedBy: ['luis', 'tyler', 'test'],
    comments: [
      { from: 'luis', text: 'The halal cart on Lex. Chicken over rice, extra white sauce.', minutesAgo: 13 * HOUR + 40 },
      { from: 'sofia', text: 'The bagel place on 69th. Do not tell anyone.', minutesAgo: 13 * HOUR },
      { from: 'test', text: 'Second the halal cart 💯', minutesAgo: 12 * HOUR },
    ],
  },
  {
    id: postId(8),
    from: 'amara',
    text: 'Student government town hall tonight at 6 in the Assembly Hall. Bring your questions about the library hours change.',
    minutesAgo: 8 * HOUR,
    likedBy: ['sam', 'olivia', 'marcus', 'fatima', 'jordan'],
    comments: [],
  },
  {
    id: postId(9),
    from: 'luis',
    text: 'Math club puzzle of the week: how many squares are on a chessboard? (Hint: it is not 64.)',
    minutesAgo: 5 * HOUR,
    likedBy: ['hannah', 'jordan', 'ethan'],
    comments: [
      { from: 'hannah', text: '204?', minutesAgo: 4 * HOUR + 30 },
      { from: 'luis', text: 'Correct! 🏆', minutesAgo: 4 * HOUR },
    ],
  },
  {
    id: postId(10),
    from: 'camila',
    text: "Hi Hunter! I'm transferring from BMCC in the spring for Computer Science. Any tips for a new transfer student?",
    minutesAgo: 3 * HOUR,
    likedBy: ['marcus', 'amara', 'hannah', 'rafael', 'priya', 'luis', 'sofia'],
    comments: [
      {
        from: 'amara',
        text: 'Welcome! Go to the transfer orientation, it really helps you find your way around.',
        minutesAgo: 2 * HOUR + 40,
        likedBy: ['camila', 'hannah', 'priya', 'sofia', 'luis'],
        replies: [
          {
            from: 'camila',
            text: 'Is orientation in person? I work most mornings.',
            minutesAgo: 2 * HOUR + 30,
            likedBy: ['amara'],
            replies: [
              {
                from: 'amara',
                text: 'There is an evening session too, Thursdays at 6.',
                minutesAgo: 2 * HOUR + 20,
                likedBy: ['camila', 'rafael'],
                replies: [
                  {
                    from: 'rafael',
                    text: 'I went to the evening one last week. They give you a campus map with the shortcut bridges marked.',
                    minutesAgo: 2 * HOUR + 10,
                    likedBy: ['camila', 'marcus', 'amara'],
                    replies: [
                      {
                        from: 'camila',
                        text: 'Shortcut bridges?? Okay I am definitely going.',
                        minutesAgo: 2 * HOUR,
                        replies: [
                          { from: 'marcus', text: 'The skybridges between buildings. Life changing in February.', minutesAgo: 110 },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
          { from: 'priya', text: 'Also: the CS department has peer mentors for transfers. Ask for one!', minutesAgo: 2 * HOUR + 25, likedBy: ['camila', 'amara'] },
          { from: 'sofia', text: 'And the Writing Center does transfer essay help.', minutesAgo: 2 * HOUR + 15 },
        ],
      },
      { from: 'marcus', text: 'Get to know the tutoring center early. Also the elevators are slow, leave 10 extra minutes 😂', minutesAgo: 2 * HOUR },
      { from: 'rafael', text: 'Fellow BMCC transfer here! See you in CSCI 135.', minutesAgo: HOUR },
    ],
  },
  {
    id: postId(11),
    from: 'jordan',
    text: 'Korean-English language exchange meets Mondays at 5 in the library cafe. All levels welcome 🇰🇷',
    minutesAgo: 90,
    likedBy: ['fatima', 'priya', 'nadia'],
    comments: [],
  },
  // BMCC
  {
    id: postId(21),
    from: 'robert',
    text: 'Veterans resource center is hosting a coffee hour Wednesday at 10. Vets and military families welcome.',
    minutesAgo: 2 * DAY - HOUR,
    likedBy: ['kevin', 'maria', 'grace', 'other'],
    comments: [{ from: 'kevin', text: 'Thanks for organizing this, Robert.', minutesAgo: 2 * DAY - 2 * HOUR }],
  },
  {
    id: postId(22),
    from: 'jasmine',
    text: 'Nursing students: does anyone have a good way to memorize the cranial nerves? My brain is full.',
    minutesAgo: 2 * DAY - 5 * HOUR,
    likedBy: ['zara', 'aaliyah', 'grace'],
    comments: [
      {
        from: 'zara',
        text: 'Make a silly sentence with the first letters. Mine is too rude to post here 😂',
        minutesAgo: 2 * DAY - 6 * HOUR,
        likedBy: ['jasmine', 'aaliyah', 'grace', 'other'],
        replies: [
          {
            from: 'aaliyah',
            text: 'Flashcards with the functions on the back worked for me. Anki is free.',
            minutesAgo: 2 * DAY - 6 * HOUR - 20,
            likedBy: ['jasmine', 'zara'],
            replies: [{ from: 'jasmine', text: 'Downloading Anki right now, thank you!', minutesAgo: 2 * DAY - 6 * HOUR - 40 }],
          },
          { from: 'other', text: 'Study group in the library Thursdays, we quiz each other on these.', minutesAgo: 2 * DAY - 6 * HOUR - 30, likedBy: ['jasmine'] },
        ],
      },
      { from: 'jasmine', text: 'Hahaha okay I will make my own.', minutesAgo: 2 * DAY - 7 * HOUR },
    ],
  },
  {
    id: postId(23),
    from: 'tuan',
    text: 'Made a Discord bot that pings you when a seat opens in a full class. Want to test it? DM me.',
    minutesAgo: DAY + 11 * HOUR,
    likedBy: ['aaliyah', 'chris', 'daniel', 'andre', 'other', 'mei'],
    comments: [
      { from: 'aaliyah', text: 'This is genius. Open source it!', minutesAgo: DAY + 10 * HOUR },
      { from: 'tuan', text: 'Repo coming this weekend 🙏', minutesAgo: DAY + 9 * HOUR + 30 },
    ],
  },
  {
    id: postId(24),
    from: 'maria',
    text: 'Does anyone know if the BMCC Early Childhood Center has evening hours? I have a 6pm class next term.',
    minutesAgo: DAY + 7 * HOUR,
    likedBy: ['diego', 'kevin'],
    comments: [
      { from: 'diego', text: 'They close at 6, but the student parent office can help you find evening care. Room S-230.', minutesAgo: DAY + 6 * HOUR },
      { from: 'maria', text: '¡Gracias Diego! I will stop by tomorrow.', minutesAgo: DAY + 5 * HOUR },
    ],
  },
  {
    id: postId(25),
    from: 'daniel',
    text: 'The sunset from the Chambers St bridge today 🌇 Shot on the department camera.',
    minutesAgo: DAY + 3 * HOUR,
    likedBy: ['yasmin', 'tuan', 'lena', 'andre', 'jasmine', 'grace', 'other'],
    comments: [{ from: 'yasmin', text: 'This belongs in a gallery.', minutesAgo: DAY + 2 * HOUR }],
  },
  {
    id: postId(26),
    from: 'lena',
    text: 'Free calculus review session Friday 2-4 in the Math Lab. Bring your questions, I will bring cookies 🍪',
    minutesAgo: 22 * HOUR,
    likedBy: ['mei', 'chris', 'aaliyah', 'grace', 'tuan'],
    comments: [
      { from: 'chris', text: 'You had me at cookies.', minutesAgo: 21 * HOUR },
      { from: 'mei', text: 'I can help out too if there is a big crowd!', minutesAgo: 20 * HOUR },
    ],
  },
  {
    id: postId(27),
    from: 'andre',
    text: 'Pickup basketball at the gym, 4pm today. Need two more to make it 5 on 5.',
    minutesAgo: 16 * HOUR,
    likedBy: ['chris', 'daniel'],
    comments: [{ from: 'chris', text: 'On my way after lab.', minutesAgo: 15 * HOUR + 30 }],
  },
  {
    id: postId(28),
    from: 'grace',
    text: 'International students: the tax workshop for F-1 visas is next Tuesday. Do not skip it like I did last year 😬',
    minutesAgo: 11 * HOUR,
    likedBy: ['mei', 'lena', 'zara'],
    comments: [{ from: 'lena', text: 'Thank you for the reminder!', minutesAgo: 10 * HOUR }],
  },
  {
    id: postId(29),
    from: 'yasmin',
    text: 'Open mic this Thursday in the Fiterman lobby. Poetry, music, comedy, anything goes. Sign-up sheet at 5:30.',
    minutesAgo: 6 * HOUR,
    likedBy: ['daniel', 'jasmine', 'kevin', 'maria', 'other'],
    comments: [
      { from: 'kevin', text: 'Might finally read something I wrote. No promises.', minutesAgo: 5 * HOUR },
      { from: 'yasmin', text: 'You got this, Kevin!', minutesAgo: 4 * HOUR + 30 },
    ],
  },
  {
    id: postId(30),
    from: 'chris',
    text: 'Robotics club build night: our robot drove in a straight line for the first time 🤖 Huge win.',
    minutesAgo: 2 * HOUR,
    likedBy: ['tuan', 'andre', 'lena', 'aaliyah'],
    comments: [{ from: 'tuan', text: 'Next stop: turning left.', minutesAgo: HOUR }],
  },
  // Hunter again: new Posts go at the end, since comment ids come from a Post's place in this list.
  // The seeded test Student's own Post, so signing in as them shows notifications (#96).
  {
    id: postId(12),
    from: 'test',
    text: 'Does anyone know if the library stays open late during finals week? Looking for a quiet spot after 10pm.',
    minutesAgo: 5 * HOUR,
    likedBy: ['priya', 'marcus', 'hannah', 'ethan', 'olivia'],
    comments: [
      {
        from: 'priya',
        text: 'It is open until 2am the last two weeks of the semester!',
        minutesAgo: 4 * HOUR + 30,
        likedBy: ['test', 'marcus', 'hannah'],
        replies: [
          {
            from: 'test',
            text: 'Amazing, thank you! Is the 7th floor still the silent floor?',
            minutesAgo: 4 * HOUR,
            likedBy: ['priya', 'ethan', 'olivia', 'marcus'],
            replies: [
              { from: 'priya', text: 'Yes, and they actually enforce it now 😅', minutesAgo: 3 * HOUR + 30 },
              { from: 'ethan', text: 'Bring a sweater, it is freezing up there.', minutesAgo: 3 * HOUR },
            ],
          },
        ],
      },
      {
        from: 'marcus',
        text: 'The 24-hour study room in the West building is good too if the library fills up.',
        minutesAgo: 2 * HOUR,
        likedBy: ['test', 'priya'],
      },
    ],
  },
];
