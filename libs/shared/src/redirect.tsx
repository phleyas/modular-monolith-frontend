import { useNavigate } from '@solidjs/router';

export function Redirect(props: Readonly<{ to: string }>) {
  useNavigate()(props.to, { replace: true });
  return null;
}
