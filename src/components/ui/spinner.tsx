import { Loader2Icon } from "lucide-react"

import { cn } from "@/lib/utils"
import { getLocaleTexts } from "@/i18n"

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <Loader2Icon
      role="status"
      aria-label={getLocaleTexts().common.ariaLabels.loading}
      className={cn("size-4 animate-spin motion-reduce:animate-none", className)}
      {...props}
    />
  )
}

export { Spinner }
