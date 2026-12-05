import { PageColumn, PageHeader } from '@/components/page-header';
import { StudentPicker } from '@/components/student-picker';

export default function FindStudentsPage() {
  return (
    <PageColumn>
      <PageHeader title="Find Students" fallbackHref="/chats" />
      <StudentPicker />
    </PageColumn>
  );
}
