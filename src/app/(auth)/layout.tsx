import { AuthFrame } from '@/features/auth';

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return <AuthFrame>{children}</AuthFrame>;
}
