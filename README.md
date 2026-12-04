# CUNY Connect

A social platform for CUNY students, scoped to each campus, where students find and talk with the people in their classes.

## What it does

Every student signs up with a verified CUNY email and picks one Home Campus.
From there they can:

- **Find their Classmates** by joining the Sections they are enrolled in for the current Term.
- **Talk in Section Chats**, group conversations whose members are exactly the Students enrolled in that Section.
- **Send Direct Messages** to other Students.
- **Post to the Campus Feed**, where other Students on the same campus can like and comment.
- **Discover Clubs** on their campus and the meetings and events they hold.
- **Share Class Resources** such as notes, syllabi, links to free open textbooks, and used-book listings.

Students can also describe their Student Type (freshman, transfer, international, returning adult or student parent) so they can find others in the same situation.

## Stack

- **Mobile app:** React Native.
- **Backend:** [Supabase](https://supabase.com) for Students, Campuses, Courses, Sections, Posts and everything else outside of chat.
- **Chat:** [Stream Chat](https://getstream.io/chat/) for Section Chats and Direct Messages.

Supabase is the source of truth for Section enrollment.
Server-side functions mirror enrollment into Stream channel membership and mint Stream user tokens, so the Stream secret never ships in the app.
See [ADR 0001](docs/adr/0001-chat-on-stream-membership-in-supabase.md) for the reasoning.

## Status

Early development.
The domain model and first architecture decision are in place, and the app itself is not yet scaffolded.
Setup instructions will be added here once there is code to run.

## Project docs

| Path                             | What it holds                                                          |
| -------------------------------- | ---------------------------------------------------------------------- |
| [`GLOSSARY.md`](GLOSSARY.md)     | The shared vocabulary for the domain (Campus, Section, Classmate, ...). |
| [`docs/adr/`](docs/adr/)         | Architecture decision records.                                         |
| [`docs/agents/`](docs/agents/)   | Conventions for AI coding agents working in this repo.                 |
| [`AGENTS.md`](AGENTS.md)         | Entry point for agent instructions.                                    |

Please use the terms defined in `GLOSSARY.md` in code, issues and PRs, and avoid the synonyms it lists.
For example, say "Section" rather than "class", and "Student" rather than "user".

## Contributing

Work is tracked in [GitHub Issues](https://github.com/mykaelsss/CunyConnect/issues).
New issues are labelled `needs-triage` until a maintainer reviews them.

## License

[MIT](LICENSE)
