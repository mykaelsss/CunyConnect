import { redirect } from 'next/navigation';

/** The older /student/<id> address, kept so links already shared still open the profile. */
export default async function StudentRedirect({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/students/${(await params).id}`);
}
