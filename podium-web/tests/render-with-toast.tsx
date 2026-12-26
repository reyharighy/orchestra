import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement } from "react";

import { ToastProvider } from "../src/components/ui/toast-provider";

export function renderWithToast(ui: ReactElement): RenderResult {
  return render(<ToastProvider>{ui}</ToastProvider>);
}
