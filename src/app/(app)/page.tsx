import { redirect } from 'next/navigation';

/** No dashboard yet: start on the leads list. */
export default function Home() {
  redirect('/leads');
}
