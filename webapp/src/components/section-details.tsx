import { formatMeeting, instructionModeLabels, type Section } from '@cuny-connect/shared/sections';

export function SectionDetails({ section }: { section: Section }) {
  return (
    <div className="space-y-1 text-sm">
      <strong>
        {section.sectionCode} · Class {section.classNumber}
      </strong>
      <p>
        {section.instructor ?? 'Instructor TBA'} · {instructionModeLabels[section.instructionMode]}
      </p>
      {section.meetings.length ? (
        section.meetings.map((m, i) => (
          <p key={i}>
            {formatMeeting(m)} {m.room}
          </p>
        ))
      ) : (
        <p>Meeting times TBA</p>
      )}
    </div>
  );
}
