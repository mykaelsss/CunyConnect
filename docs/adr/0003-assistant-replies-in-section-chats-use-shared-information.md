# The Assistant's replies in a Section Chat use only information every member can see

ADR 0002 limits the Assistant to the asking Student's permissions, which is not enough in a Section Chat, because everyone in it reads the reply.
So a reply posted to a Section Chat uses only what all its members can already see.
An answer that needs the asking Student's own information, such as their Schedule, is shown only to them first, and reaches the chat only if they choose to share it.
That confirmation covers their own information and never a Classmate's.

## Considered Options

- **A warning to accept before the question is sent.** Rejected: the Student would agree to share an answer they have not seen, and the app cannot yet tell whether the question needs personal information.
- **Replying with whatever the asking Student can see.** Rejected: one question could publish their Schedule to the whole Section, and another member's message could steer the Assistant into doing it.
