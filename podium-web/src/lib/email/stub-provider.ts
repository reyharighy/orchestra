import type { EmailMessage, EmailProvider } from "./types";

export class StubEmailProvider implements EmailProvider {
  readonly messages: EmailMessage[] = [];
  private nextFailure: Error | null = null;

  failNext(error: Error = new Error("Email send failed")): void {
    this.nextFailure = error;
  }

  clear(): void {
    this.messages.length = 0;
  }

  async send(message: EmailMessage): Promise<void> {
    if (this.nextFailure) {
      const error = this.nextFailure;
      this.nextFailure = null;
      throw error;
    }
    this.messages.push(message);
  }
}
