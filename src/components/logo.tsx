import Image from "next/image";
import { cn } from "@/lib/utils";

export const BRAND_TAGLINE = "Distributeur officiel produits SHW 3DLAB";

export function Logo({ size = 28, withText = true, tagline = true, className }: {
  size?: number; withText?: boolean; tagline?: boolean; className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Image src="/brand/logo.png" alt="DetailDesk" width={size} height={size}
        className="shrink-0" priority />
      {withText && (
        <span className="flex flex-col leading-tight">
          <span className="font-bold tracking-tight">DetailDesk</span>
          {tagline && (
            <span className="hidden text-[9px] font-medium uppercase tracking-wider text-muted-foreground sm:block">
              {BRAND_TAGLINE}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
