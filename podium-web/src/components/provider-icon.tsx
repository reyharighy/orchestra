import { DiscordIcon, GitHubIcon, GoogleIcon } from "./provider-icons";

export function ProviderIcon({ provider }: { provider: string }) {
  if (provider === "google") {
    return <GoogleIcon className="size-[18px]" />;
  }
  if (provider === "github") {
    return <GitHubIcon className="size-5 text-foreground" />;
  }
  if (provider === "discord") {
    return <DiscordIcon className="size-5 text-[#5865F2]" />;
  }
  return null;
}
