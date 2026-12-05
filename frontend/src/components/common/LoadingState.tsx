import { Loader2 } from "lucide-react";

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = "Running Monte Carlo simulation..." }: LoadingStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-[#1A2338] bg-[#0D1322] px-6 py-10 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-[#7C5CFF]" />
      <p className="mt-2.5 text-xs font-medium text-[#EEF2FF]">{message}</p>
      <p className="mt-1 text-[11px] text-[#7F8EA8]">
        Executing risk-neutral paths via Python mc_pricer engine
      </p>
    </div>
  );
}
