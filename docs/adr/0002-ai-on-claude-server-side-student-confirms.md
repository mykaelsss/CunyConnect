# AI runs on Claude in server functions, and the Student confirms anything it does for them

Every AI feature (Schedule import, the Assistant, the Open Textbook finder and translation) calls Claude from Supabase Edge Functions, with the Claude API key kept as a server secret, following the same pattern ADR 0001 uses for the Stream secret.
The Assistant acts only through the same server functions the app itself calls, running with the requesting Student's permissions, so it can never see or do anything that Student could not.
AI output that would change Section enrollment or speak for a Student (a Schedule read from a screenshot, a message the Assistant drafts for a Section Chat) is shown to the Student to confirm before it takes effect, because a wrong enrollment drops them into a stranger's Section Chat and is mirrored into Stream.

## Considered Options

- **Calling Claude directly from the mobile app.** Rejected: the API key would ship in the app bundle.
- **Giving the Assistant service-role access to Supabase and Stream.** Rejected: simpler to build, but one bad tool call could read or post across any Campus.
- **Letting AI output take effect without confirmation.** Rejected: saves a tap, but misread screenshots and wrong drafts would act silently in a Student's name.

## Consequences

- Each new Assistant capability needs a server function the app could also call, rather than a shortcut only the Assistant uses.
- Schedule import and Assistant flows need a confirmation step in the UI, which the demo script should show rather than skip.
