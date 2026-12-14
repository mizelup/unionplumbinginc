import logo from '../assets/logo.png';
import { env } from '../config/env';

export function Logo({ className }: { className?: string }) {
  return <img src={logo} alt={env.APP_NAME} className={className} />;
}