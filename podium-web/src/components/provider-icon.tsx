import { GitHubIcon, GoogleIcon } from "./provider-icons";

export function ProviderIcon({
  provider,
  className,
}: {
  provider: string;
  className?: string;
}) {
  if (provider === "google") {
    return <GoogleIcon className={className} />;
  }
  if (provider === "github") {
    return <GitHubIcon className={className} />;
  }
  return null;
}
