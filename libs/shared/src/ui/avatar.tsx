import { AvatarPlaceholder } from './avatar-placeholder';

export function Avatar({ src }: Readonly<{ src?: string | null }>) {
  return src ? (
    <img className="w-10 h-10 rounded-full" src={src} height={10} width={10} alt="avatar" />
  ) : (
    <AvatarPlaceholder />
  );
}
