import { AuthFrame } from './auth-frame';

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return <AuthFrame>{children}</AuthFrame>;
}
