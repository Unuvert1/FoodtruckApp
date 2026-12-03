import { PlatformClerkProvider } from "@/components/clerk-provider";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <PlatformClerkProvider>
      <div className="street min-h-dvh bg-background text-foreground">{children}</div>
    </PlatformClerkProvider>
  );
}
